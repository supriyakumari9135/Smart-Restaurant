import { MenuItemPreview } from '@/types/domain';

export interface MenuCategoryPreview {
  id: string;
  label: string;
  tileBg: string;
  badgeColor: string;
  emoji: string;
}

export const MENU_CATEGORIES_PREVIEW: MenuCategoryPreview[] = [
  { id: 'all', label: 'All Dishes', tileBg: 'bg-blue-50', badgeColor: 'text-[#2563EB]', emoji: '🍽️' },
  { id: 'Pizza', label: 'Pizza', tileBg: 'bg-orange-50', badgeColor: 'text-[#F97316]', emoji: '🍕' },
  { id: 'Burgers', label: 'Burgers', tileBg: 'bg-yellow-50', badgeColor: 'text-amber-700', emoji: '🍔' },
  { id: 'Pasta & Bowls', label: 'Bowls & Pasta', tileBg: 'bg-emerald-50', badgeColor: 'text-[#10B981]', emoji: '🥗' },
  { id: 'Desserts', label: 'Desserts', tileBg: 'bg-pink-50', badgeColor: 'text-[#EC4899]', emoji: '🍰' },
  { id: 'Beverages', label: 'Drinks', tileBg: 'bg-purple-50', badgeColor: 'text-[#8B5CF6]', emoji: '🍹' },
];

export const MENU_ITEMS_PREVIEW: MenuItemPreview[] = [
  {
    id: 'dish-1',
    name: 'Cheesy Smash Burger',
    description: 'Double seared patty, aged melted cheddar, crisp lettuce, vine tomato & house sauce on toasted brioche.',
    category: 'Burgers',
    price: 17.5,
    rating: 4.9,
    reviewCount: 234,
    prepTimeMinutes: 14,
    dietary: 'non-veg',
    image: '/images/food-burger.jpg',
    popular: true,
  },
  {
    id: 'dish-2',
    name: 'Wood-Fired Margherita',
    description: '48-hour fermented sourdough crust topped with San Marzano tomato sauce, fior di latte & fresh basil.',
    category: 'Pizza',
    price: 18.0,
    rating: 4.8,
    reviewCount: 189,
    prepTimeMinutes: 12,
    dietary: 'veg',
    image: '/images/food-pizza.jpg',
    popular: true,
  },
  {
    id: 'dish-3',
    name: 'Truffle Wild Mushroom Pasta',
    description: 'Silky tagliatelle tossed with roasted chanterelles, black truffle cream, aged parmesan & thyme.',
    category: 'Pasta & Bowls',
    price: 21.0,
    rating: 4.9,
    reviewCount: 148,
    prepTimeMinutes: 16,
    dietary: 'veg',
    image: '/images/food-pasta.jpg',
    popular: true,
  },
  {
    id: 'dish-4',
    name: 'Avocado Quinoa Power Bowl',
    description: 'Tri-color quinoa, spiced roasted chickpeas, sliced avocado, cucumber ribbons & cherry tomatoes.',
    category: 'Pasta & Bowls',
    price: 15.5,
    rating: 4.7,
    reviewCount: 112,
    prepTimeMinutes: 10,
    dietary: 'vegan',
    image: '/images/food-salad.jpg',
  },
  {
    id: 'dish-5',
    name: 'Molten Berry Lava Cake',
    description: 'Warm Belgian dark chocolate cake with flowing ganache center, fresh raspberries & mint.',
    category: 'Desserts',
    price: 12.0,
    rating: 4.9,
    reviewCount: 175,
    prepTimeMinutes: 11,
    dietary: 'veg',
    image: '/images/food-dessert.jpg',
    popular: true,
  },
  {
    id: 'dish-6',
    name: 'Sparkling Yuzu Berry Mocktail',
    description: 'Chilled botanical yuzu infusion muddled with blackberries, raspberries & garden mint.',
    category: 'Beverages',
    price: 8.5,
    rating: 4.8,
    reviewCount: 96,
    prepTimeMinutes: 4,
    dietary: 'vegan',
    image: '/images/food-drink.jpg',
  },
];
