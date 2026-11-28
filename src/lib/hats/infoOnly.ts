/** An item's own setting wins; null/undefined follows its hat. */
export function effectiveInfoOnly(itemInfoOnly: boolean | null | undefined, hatInfoOnly: boolean | null | undefined): boolean {
  return itemInfoOnly ?? hatInfoOnly ?? false;
}
