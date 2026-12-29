import argparse
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
from uuid import UUID

from .postgres import DOCTOR_FIELDS, open_pool


APPOINTMENT_TABLES = {
    "appointments": ("id", "doctor", "clinic", "date", "time", "visit_type"),
    "appointment_owners": ("appointment_id", "owner", "patient_name"),
    "appointment_doctors": ("appointment_id", "doctor_id"),
    "appointment_consultations": ("appointment_id", "details"),
}
PROFILE_COLUMNS = (
    "id", "user_id", "email", *DOCTOR_FIELDS, "status", "version",
    "submitted_at", "reviewed_at", "reviewed_by", "review_note",
)


def auth_user_id(owner):
    if not owner.startswith("user:"):
        raise ValueError("A doctor or reviewer in SQLite has no Supabase Auth user ID.")
    return UUID(owner[5:])


def doctor_row(row):
    details = json.loads(row["details"])
    reviewer = auth_user_id(row["reviewed_by"]) if row["reviewed_by"] else None
    return (
        row["id"], auth_user_id(row["owner"]), row["email"],
        *(details[field] for field in DOCTOR_FIELDS), row["status"], row["version"],
        row["submitted_at"], row["reviewed_at"], reviewer, row["review_note"],
    )


def copy_rows(target, table, columns, rows):
    fields = ", ".join(columns)
    placeholders = ", ".join("?" for _ in columns)
    return target.execute_many(f"INSERT INTO public.{table} ({fields}) VALUES ({placeholders})", rows)


def import_database(source_path, target):
    tables = ("doctor_profiles", *APPOINTMENT_TABLES)
    with closing(sqlite3.connect(f"{source_path.resolve().as_uri()}?mode=ro", uri=True)) as source:
        source.row_factory = sqlite3.Row
        source.execute("BEGIN")
        source_tables = {row[0] for row in source.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        if "appointments" not in source_tables:
            raise ValueError("The source file does not contain the Wellnest appointments table.")
        target.execute("SET LOCAL lock_timeout = '5s'")
        target.execute(f"LOCK TABLE {', '.join(f'public.{table}' for table in tables)} IN ACCESS EXCLUSIVE MODE")
        if any(target.execute(f"SELECT 1 FROM public.{table} LIMIT 1").fetchone() for table in tables):
            raise ValueError("The destination already contains doctor or appointment records. Import requires empty destination tables.")

        counts = dict.fromkeys(tables, 0)
        if "doctor_profiles" in source_tables:
            rows = source.execute("SELECT * FROM doctor_profiles")
            counts["doctor_profiles"] = copy_rows(target, "doctor_profiles", PROFILE_COLUMNS, map(doctor_row, rows))
        for table, columns in APPOINTMENT_TABLES.items():
            if table in source_tables:
                # Older SQLite files predate some columns; import those as empty text.
                present = {row["name"] for row in source.execute(f"PRAGMA table_info({table})")}
                selected = ", ".join(column if column in present else f"'' AS {column}" for column in columns)
                rows = source.execute(f"SELECT {selected} FROM {table}")
                counts[table] = copy_rows(target, table, columns, map(tuple, rows))

        for table in ("doctor_profiles", "appointments"):
            row = target.execute(f"SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM public.{table}").fetchone()
            target.execute(f"ALTER TABLE public.{table} ALTER COLUMN id RESTART WITH {int(row['next_id'])}")
        return counts


def main():
    parser = argparse.ArgumentParser(description="Copy an existing Wellnest SQLite database into empty Supabase tables.")
    parser.add_argument("--source", type=Path, required=True)
    args = parser.parse_args()
    dsn = os.getenv("WELLNEST_DATABASE_URL")
    if not dsn:
        parser.error("Set WELLNEST_DATABASE_URL in the server terminal first.")

    from pg8000.dbapi import Error as PostgresError

    try:
        with open_pool(dsn) as pool:
            with pool.connection() as connection:
                counts = import_database(args.source, connection)
    except PostgresError as error:
        # PostgreSQL constraint details can contain private record values.
        details = error.args[0] if error.args and isinstance(error.args[0], dict) else {}
        parser.exit(1, f"Import rolled back. PostgreSQL reported {details.get('C', type(error).__name__)}.\n")
    except (OSError, ValueError, KeyError, sqlite3.Error) as error:
        parser.exit(1, f"Import failed: {error}\n")
    for table, count in counts.items():
        print(f"{table}: {count} rows imported")


if __name__ == "__main__":
    main()
