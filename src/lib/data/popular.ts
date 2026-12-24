export interface PopularPlace {
  name: string;
  city: string;
  lat: number;
  lng: number;
}

/** Lightweight quick-pick list for the location card (kept separate to stay out of the seed data bundle). */
export const POPULAR_PLACES: PopularPlace[] = [
  { name: "Indiranagar", city: "Bengaluru", lat: 12.9784, lng: 77.6408 },
  { name: "Koramangala", city: "Bengaluru", lat: 12.9352, lng: 77.6245 },
  { name: "HSR Layout", city: "Bengaluru", lat: 12.9116, lng: 77.6473 },
  { name: "Jayanagar", city: "Bengaluru", lat: 12.925, lng: 77.5938 },
  { name: "Whitefield", city: "Bengaluru", lat: 12.9698, lng: 77.75 },
  { name: "Yelahanka", city: "Bengaluru", lat: 13.1007, lng: 77.5963 },
];
