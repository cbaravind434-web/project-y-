from contextlib import closing, contextmanager
import ssl
from urllib.parse import parse_qs, unquote, urlsplit


DOCTOR_FIELDS = (
    "full_name", "specialty", "qualifications", "registration_number",
    "registration_authority", "experience_years", "clinic", "location",
    "consultation_fee", "bio",
)


class PostgresConnection:
    def __init__(self, connection):
        self.connection = connection

    def execute(self, query, parameters=()):
        # Shared queries use SQLite's positional placeholder syntax.
        with closing(self.connection.cursor()) as cursor:
            cursor.execute(query.replace("?", "%s"), parameters)
            columns = [column[0] for column in cursor.description] if cursor.description else []
            rows = [dict(zip(columns, row)) for row in cursor.fetchall()] if columns else []
            return PostgresResult(rows, cursor.rowcount)

    def execute_many(self, query, rows):
        with closing(self.connection.cursor()) as cursor:
            cursor.executemany(query.replace("?", "%s"), rows)
            return cursor.rowcount

    def lock_booking(self, doctor_key):
        self.execute("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", (doctor_key,))

    def submit_profile(self, account, profile, submitted_at):
        details = profile.model_dump(exclude={"version"})
        fields = ", ".join(DOCTOR_FIELDS)
        updates = ", ".join(f"{field} = excluded.{field}" for field in DOCTOR_FIELDS)
        placeholders = ", ".join("?" for _ in DOCTOR_FIELDS)
        return self.execute(f"""
            INSERT INTO doctor_profiles (user_id, email, {fields}, submitted_at)
            VALUES (?, ?, {placeholders}, ?)
            ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, {updates},
                status = 'pending', submitted_at = excluded.submitted_at,
                version = doctor_profiles.version + 1, reviewed_at = NULL,
                reviewed_by = NULL, review_note = ''
            WHERE doctor_profiles.status != 'approved' AND doctor_profiles.version = ?
        """, (account.owner.removeprefix("user:"), account.email,
              *(details[field] for field in DOCTOR_FIELDS), submitted_at, profile.version))


class PostgresResult:
    def __init__(self, rows, rowcount):
        self.rows = iter(rows)
        self.rowcount = rowcount

    def __iter__(self):
        return self.rows

    def fetchone(self):
        return next(self.rows, None)


class PostgresPool:
    def __init__(self, pool):
        self.pool = pool

    @contextmanager
    def connection(self):
        with closing(self.pool.connection()) as connection:
            connection.begin()
            try:
                yield PostgresConnection(connection)
            except BaseException:
                connection.rollback()
                raise
            else:
                connection.commit()


@contextmanager
def open_pool(dsn):
    from dbutils.pooled_db import PooledDB
    from pg8000 import dbapi

    url = urlsplit(dsn)
    if url.scheme not in ("postgres", "postgresql") or not url.hostname or not url.username:
        raise ValueError("WELLNEST_DATABASE_URL must be a PostgreSQL connection URI.")
    options = parse_qs(url.query)
    sslmode = options.get("sslmode", ["verify-full"])[0]
    if sslmode == "disable":
        ssl_context = False
    elif sslmode in ("require", "verify-ca", "verify-full"):
        ssl_context = ssl.create_default_context(cafile=options.get("sslrootcert", [None])[0])
        ssl_context.check_hostname = sslmode == "verify-full"
        if sslmode == "require":
            ssl_context.verify_mode = ssl.CERT_NONE
    else:
        raise ValueError("WELLNEST_DATABASE_URL has an unsupported PostgreSQL sslmode.")

    pool = PooledDB(
        dbapi, mincached=1, maxcached=4, maxconnections=4, blocking=True,
        setsession=("SET search_path TO public", "SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL READ COMMITTED"),
        host=url.hostname, port=url.port or 5432, database=unquote(url.path.lstrip("/")) or "postgres",
        user=unquote(url.username), password=unquote(url.password or ""), ssl_context=ssl_context,
        timeout=30,
    )
    with closing(pool):
        yield PostgresPool(pool)
