import type { Venue } from './venues'

/** A stadium photo with the credit its licence asks for. */
export default function Photo({ venue: { photo, name } }: { venue: Venue }) {
  if (!photo) return null
  return (
    <figure className="photo">
      <img key={photo.src} src={photo.src} alt={name} width="960" height="600" />
      <figcaption>
        Photo: <a href={photo.page}>{photo.credit}</a>
        {photo.license && (
          <>, {photo.licenseUrl ? <a href={photo.licenseUrl}>{photo.license}</a> : photo.license}</>
        )}
      </figcaption>
    </figure>
  )
}
