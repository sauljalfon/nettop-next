import type { TextPiece } from '../textPieces'
import Name from './Name'

/** Text pieces with every name isolated in <bdi>, so digits beside it keep their order. */
export default function Pieces({
  pieces,
  titled,
}: {
  pieces: readonly TextPiece[]
  /** False: the names carry no tooltip of their own (the caller's title holds the whole text). */
  titled?: boolean
}) {
  return (
    <>
      {pieces.map((p, i) =>
        'name' in p ? <Name key={i} text={p.name} titled={titled} /> : p.text,
      )}
    </>
  )
}
