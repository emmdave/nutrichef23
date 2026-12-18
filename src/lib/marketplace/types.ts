// Shapes the customer screens render. Built from database rows in queries.ts, or from sample
// data on the /design preview.

export type ChefSummary = {
  id: string;
  /** "Chef Amara Obi" */
  name: string;
  kitchenName: string | null;
  /** "Nigerian · Local" */
  cuisine: string;
  /** "Lekki": first service area, else the city. */
  area: string;
  imageUrl: string | null;
  coverUrl: string | null;
  rating: string | null;
  reviewCount: number;
  isOpen: boolean;
  /** Order-to-door estimate in minutes, or null when unknown. */
  etaMins: number | null;
};

export type ChefDetails = ChefSummary & {
  bio: string | null;
  city: string;
  serviceAreas: string[];
  specialties: string[];
  yearsExperience: number | null;
  prepMins: number | null;
};

export type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  calories: number | null;
  category: string | null;
  imageUrl: string | null;
  /** False when the chef switched it off or it is out of stock. */
  available: boolean;
};

export type DishResult = MenuItem & { chefId: string; chefName: string };

export type Review = { id: string; rating: number; comment: string | null; createdAt: string };

/** What the storefront needs to know about the customer's cart. */
export type StorefrontCart = {
  /** Quantities of this chef's dishes in the cart. Empty when the cart holds another kitchen's food. */
  quantities: Record<string, number>;
  /** Name of the other kitchen when the cart holds someone else's food, else null. */
  otherKitchen: string | null;
  /** Custom blends in the cart (they have no menu item), for the "View cart" bar. */
  extra?: { count: number; subtotal: number };
};
