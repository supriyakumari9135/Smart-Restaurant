export interface RestaurantPreviewMeta {
  name: string;
  branch: string;
  tagline: string;
  currency: string;
  timezone: string;
}

export const SAMPLE_RESTAURANT: RestaurantPreviewMeta = {
  name: 'Saffron & Oak Kitchen',
  branch: 'Downtown Flagship',
  tagline: 'Wood-Fired Classics & Craft Plates',
  currency: 'USD',
  timezone: 'America/New_York',
};
