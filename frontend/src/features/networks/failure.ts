import { APIError } from '../../shared/api'

/** Message for a failed save: the server's own text for 409/422, else a generic one. */
export function failure(error: unknown) {
  return error instanceof Error && error.message
    ? error.message
    : 'Could not save. Check the API logs.'
}

/** The server said the network is not there (someone removed it already). */
export const isGone = (error: unknown) =>
  error instanceof APIError && error.status === 404
