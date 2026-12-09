/** URL that checks access and redirects to a short-lived signed link (usable on server and client). */
export const documentHref = (id: string, download = false) => `/documents/${id}/open${download ? "?download=1" : ""}`;
