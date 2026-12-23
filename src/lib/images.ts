export function imageUrl(id: string): string {
  return `/api/images/${encodeURIComponent(id)}`;
}

export function listingImageUrls(imageIds: string[] | undefined | null): string[] {
  return (imageIds ?? []).map((id) => imageUrl(id));
}
