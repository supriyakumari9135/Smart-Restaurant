import { CheckCircle2, Flame, FolderKanban, ShoppingBag, UtensilsCrossed, XCircle } from 'lucide-react';
import { SearchBar } from '@/components/common/search-bar';
import { StatCard } from '@/components/dashboard/stat-card';
import { DietaryType, ItemAvailabilityStatus, MenuCategoryItem, MenuStats } from '@/types/phase4';

export function MenuStatisticsCard({ stats }: { stats: MenuStats }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <StatCard
        title="Total Items"
        value={String(stats.totalItems)}
        subtitle="Across all categories"
        icon={UtensilsCrossed}
        accent="blue"
      />
      <StatCard
        title="Published"
        value={String(stats.publishedItems)}
        subtitle="Visible on menu"
        icon={ShoppingBag}
        accent="purple"
      />
      <StatCard
        title="Available"
        value={String(stats.availableItems)}
        subtitle="Ready to order"
        icon={CheckCircle2}
        accent="green"
      />
      <StatCard
        title="Sold Out"
        value={String(stats.soldOutItems)}
        subtitle="Marked unavailable"
        icon={XCircle}
        accent="pink"
      />
      <StatCard
        title="Categories"
        value={String(stats.totalCategories)}
        subtitle="Menu sections"
        icon={FolderKanban}
        accent="blue"
      />
      <StatCard
        title="Bestsellers"
        value={String(stats.bestsellers)}
        subtitle="Highlighted dishes"
        icon={Flame}
        accent="orange"
      />
    </div>
  );
}

export function MenuSearchBar({
  value,
  onChange,
  placeholder = 'Search dishes, ingredients, tags...',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return <SearchBar value={value} onChange={onChange} placeholder={placeholder} />;
}

export function MenuFilters({
  categories,
  categoryId,
  dietaryType,
  availabilityStatus,
  sort,
  onCategoryChange,
  onDietaryChange,
  onAvailabilityChange,
  onSortChange,
}: {
  categories: MenuCategoryItem[];
  categoryId: string;
  dietaryType: '' | DietaryType;
  availabilityStatus: '' | ItemAvailabilityStatus;
  sort?: 'displayOrder' | 'price_asc' | 'price_desc' | 'popularity' | 'newest';
  onCategoryChange: (value: string) => void;
  onDietaryChange: (value: '' | DietaryType) => void;
  onAvailabilityChange: (value: '' | ItemAvailabilityStatus) => void;
  onSortChange?: (value: 'displayOrder' | 'price_asc' | 'price_desc' | 'popularity' | 'newest') => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <select
        value={categoryId}
        onChange={(event) => onCategoryChange(event.target.value)}
        aria-label="Filter by category"
        className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
      >
        <option value="">All Categories ({categories.length})</option>
        {categories.map((cat) => (
          <option key={cat.id} value={cat.id}>
            {cat.name} ({cat.itemCount})
          </option>
        ))}
      </select>

      <select
        value={dietaryType}
        onChange={(event) => onDietaryChange(event.target.value as '' | DietaryType)}
        aria-label="Filter by dietary type"
        className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
      >
        <option value="">All Dietary Types</option>
        <option value="VEG">Veg</option>
        <option value="NON_VEG">Non-Veg</option>
        <option value="EGG">Egg</option>
      </select>

      <select
        value={availabilityStatus}
        onChange={(event) =>
          onAvailabilityChange(event.target.value as '' | ItemAvailabilityStatus)
        }
        aria-label="Filter by availability"
        className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
      >
        <option value="">All Availability</option>
        <option value="AVAILABLE">Available</option>
        <option value="SOLD_OUT">Sold Out</option>
        <option value="TEMPORARILY_UNAVAILABLE">Temp Unavailable</option>
      </select>

      {onSortChange && (
        <select
          value={sort ?? 'displayOrder'}
          onChange={(event) =>
            onSortChange(
              event.target.value as
                | 'displayOrder'
                | 'price_asc'
                | 'price_desc'
                | 'popularity'
                | 'newest'
            )
          }
          aria-label="Sort menu items"
          className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
        >
          <option value="displayOrder">Display Order</option>
          <option value="popularity">Popularity (Bestsellers)</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="newest">Newest Added</option>
        </select>
      )}
    </div>
  );
}
