import { checkedOrgans, organKeys, organResults, organs } from './lib/healthStatus.js'

// Flat anatomical figure, front view: the patient's left side (heart, stomach) is on the viewer's right.
// Healthy organs keep their natural colours, organs needing attention turn yellow, unchecked organs are grey.

// Left half of the outline, from the top of the head down to the crotch; the right half is its mirror image.
const outlineStart = [120, 12]
const outlineLeft = [
  ['C', 102, 12, 90, 28, 90, 48],
  ['C', 90, 64, 98, 78, 108, 84],
  ['L', 108, 98],
  ['C', 94, 102, 74, 104, 64, 110],
  ['C', 54, 116, 50, 128, 49, 142],
  ['L', 44, 212],
  ['L', 36, 284],
  ['C', 30, 292, 24, 306, 26, 320],
  ['C', 27, 328, 34, 332, 38, 326],
  ['C', 42, 318, 46, 304, 50, 294],
  ['L', 58, 214],
  ['L', 64, 160],
  ['C', 66, 150, 72, 148, 76, 152],
  ['C', 78, 190, 74, 230, 76, 268],
  ['C', 74, 310, 82, 360, 86, 390],
  ['C', 90, 420, 84, 450, 92, 478],
  ['C', 86, 490, 84, 500, 92, 504],
  ['L', 112, 504],
  ['C', 116, 500, 114, 488, 112, 478],
  ['C', 112, 440, 114, 420, 112, 392],
  ['C', 112, 350, 118, 310, 120, 292],
]

function symmetricPath(start, segments, width = 240) {
  const mirror = (x) => width - x
  const points = [start, ...segments.map((segment) => segment.slice(-2))]
  const forward = segments.map(([command, ...values]) => `${command}${values.join(' ')}`)
  const back = segments.map((segment, index) => {
    const [x, y] = points[index]
    return segment[0] === 'C'
      ? `C${mirror(segment[3])} ${segment[4]} ${mirror(segment[1])} ${segment[2]} ${mirror(x)} ${y}`
      : `L${mirror(x)} ${y}`
  }).reverse()
  return `M${start.join(' ')}${forward.join('')}${back.join('')}Z`
}

const outline = symmetricPath(outlineStart, outlineLeft)

// Vessels for the left half; the group is mirrored for the right half.
const arteries = [
  'M116 150C114 120 112 100 112 72',
  'M116 140C100 124 80 118 66 124C56 130 54 146 53 170L48 214L41 284L37 312',
  'M118 150L118 282C110 288 100 292 99 304L100 392L102 478L100 500',
  'M38 300L31 318M38 300L36 322M39 300L44 318',
  'M101 490L94 502M101 490L104 503',
]
const veins = [
  'M110 150C108 120 106 100 106 76',
  'M112 146C98 132 80 128 70 132C62 138 60 150 59 172L54 214L47 282',
  'M112 200L112 276C104 282 94 288 93 300L94 392L96 478',
]

function Vessels() {
  const half = (
    <>
      {veins.map((d) => (
        <g key={d} className="vessel vein">
          <path d={d} />
          <path className="vessel-flow" d={d} />
        </g>
      ))}
      {arteries.map((d) => (
        <g key={d} className="vessel artery">
          <path d={d} />
          <path className="vessel-flow" d={d} />
        </g>
      ))}
    </>
  )
  return (
    <g className="vessels" aria-hidden="true">
      {half}
      <g transform="translate(240 0) scale(-1 1)">{half}</g>
    </g>
  )
}

// Each organ: tissue shapes with their natural colour, plus fine detail lines.
const organArt = {
  brain: {
    tissue: [['#2f7a4f', 'M96 44C94 26 108 16 120 16C134 16 146 26 144 42C144 50 138 54 130 52C126 56 114 56 110 52C102 54 96 50 96 44Z']],
    detail: 'M104 38C108 32 114 34 116 28M120 20L120 50M126 30C130 34 136 32 138 38M104 46C110 44 112 48 118 46M124 46C130 48 134 44 138 46',
  },
  lungs: {
    tissue: [
      ['#6b3fa0', 'M114 124C100 118 84 126 80 146C76 166 76 190 80 204C92 208 104 204 114 196Z'],
      ['#4c9a3c', 'M126 124C140 118 156 126 160 146C164 166 164 190 160 204C150 208 140 204 134 198C138 186 132 176 126 172Z'],
    ],
    detail: 'M112 136L100 150L92 170M100 150L88 156M104 160L102 184M96 172L86 186M128 136L140 150L148 170M140 150L152 156M144 172L154 186',
  },
  heart: {
    tissue: [['#d8343f', 'M128 198s-16-9-19-18c-3-8 2-15 9-15 4 0 7 2 10 6 3-4 6-6 10-6 7 0 12 7 9 15-3 9-19 18-19 18z']],
    detail: 'M122 170C124 176 126 180 128 186',
  },
  liver: {
    tissue: [['#3d8fd1', 'M78 210C96 202 124 204 136 212C132 224 118 230 104 232C90 234 80 228 78 210Z']],
    detail: 'M96 214C104 216 112 220 116 226',
  },
  stomach: {
    tissue: [['#e9a7b4', 'M138 208C150 202 164 208 165 222C166 234 156 240 146 238C138 236 134 230 140 226C144 222 142 214 138 208Z']],
    detail: 'M150 214C156 218 158 226 154 232',
  },
  intestines: {
    tissue: [['#ef8a5a', 'M100 268C110 262 132 262 140 268C144 278 142 290 132 292C120 296 104 294 100 286C96 280 96 272 100 268Z']],
    // The large bowel is drawn as a thick band framing the small intestine.
    band: ['#7b3f99', 'M96 294C88 286 88 266 94 260C110 256 130 256 146 260C152 266 152 286 144 296C136 300 128 298 122 300'],
    detail: 'M104 272C110 276 116 270 122 274C128 278 134 272 138 278M104 282C110 286 116 280 122 284C128 288 132 284 136 286',
  },
  kidneys: {
    tissue: [
      ['#a8455a', 'M88 240C94 238 98 244 96 250C95 256 90 260 86 256C82 252 83 244 88 240Z'],
      ['#a8455a', 'M152 240C146 238 142 244 144 250C145 256 150 260 154 256C158 252 157 244 152 240Z'],
    ],
    detail: 'M92 246L94 250M148 246L146 250',
  },
}

// Paint order: things behind first, so the heart sits over the lungs.
const drawOrder = ['brain', 'lungs', 'heart', 'liver', 'stomach', 'intestines', 'kidneys']

export default function BodyMap({ organs: results, animate = true, size = 'large' }) {
  const checked = checkedOrgans(results)
  const description = organKeys
    .map((key) => `${organs[key]}: ${checked[key] ? organResults[checked[key]] : 'not checked'}`)
    .join(', ')

  return (
    <svg
      className={`body-map body-map-${size}${animate ? ' animated' : ''}`}
      viewBox="0 0 240 512"
      role="img"
      aria-label={`Body diagram. ${description}.`}
    >
      <path className="body-outline" d={outline} />
      <Vessels />
      <path className="airway" d="M120 80L120 130M120 130C116 134 110 138 104 146M120 130C124 134 130 138 136 146" aria-hidden="true" />
      {drawOrder.map((key) => {
        const art = organArt[key]
        return (
          <g key={key} className={`organ organ-${key} ${checked[key] ?? 'unchecked'}`}>
            <title>{`${organs[key]}: ${checked[key] ? organResults[checked[key]] : 'Not checked'}`}</title>
            {art.band && <path className="tissue-band" d={art.band[1]} style={{ '--natural': art.band[0] }} />}
            {art.tissue.map(([colour, d]) => <path key={d} className="tissue" d={d} style={{ '--natural': colour }} />)}
            <path className="organ-detail" d={art.detail} />
          </g>
        )
      })}
    </svg>
  )
}

/** The organ list beside the diagram, so results never depend on colour alone. */
export function OrganList({ organs: results }) {
  const checked = checkedOrgans(results)
  return (
    <ul className="organ-list">
      {organKeys.map((key) => (
        <li key={key} className={checked[key] ?? 'unchecked'}>
          <span className="organ-dot" aria-hidden="true" />
          <span className="organ-name">{organs[key]}</span>
          <span className="organ-result">{checked[key] ? organResults[checked[key]] : 'Not checked'}</span>
        </li>
      ))}
    </ul>
  )
}
