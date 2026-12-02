'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Clock,
  ImagePlus,
  MapPin,
  Palette,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import { USER_ROLES } from '@/constants/roles';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { restaurantService } from '@/services/restaurant.service';
import { DayOperatingHours, FullRestaurantProfile, WEEKDAYS } from '@/types/phase3';

function normalizeOperatingHours(hours?: DayOperatingHours[]): DayOperatingHours[] {
  const byDay = new Map((hours ?? []).map((h) => [h.day, h]));
  return WEEKDAYS.map(
    (day) =>
      byDay.get(day) ?? {
        day,
        isClosed: false,
        intervals: [{ open: '09:00', close: '22:00' }],
      }
  );
}

function RestaurantProfileForm({
  restaurant,
  canUpdate,
  onSaved,
}: {
  restaurant: FullRestaurantProfile;
  canUpdate: boolean;
  onSaved: () => Promise<void>;
}) {
  // Basic Information
  const [name, setName] = React.useState(restaurant.name);
  const [displayName, setDisplayName] = React.useState(restaurant.displayName ?? restaurant.name);
  const [description, setDescription] = React.useState(restaurant.description ?? '');
  const [restaurantType, setRestaurantType] = React.useState(restaurant.restaurantType);
  const [email, setEmail] = React.useState(restaurant.email);
  const [phone, setPhone] = React.useState(restaurant.phone);
  const [website, setWebsite] = React.useState(restaurant.website ?? '');
  const [logo, setLogo] = React.useState(restaurant.logo ?? '/icons/brand-mark.svg');
  const [coverImage, setCoverImage] = React.useState(
    restaurant.coverImage ?? '/illustrations/platform-hero.svg'
  );

  // Address Information
  const [street, setStreet] = React.useState(restaurant.address.street);
  const [line2, setLine2] = React.useState(restaurant.address.line2 ?? '');
  const [city, setCity] = React.useState(restaurant.address.city);
  const [state, setState] = React.useState(restaurant.address.state);
  const [postalCode, setPostalCode] = React.useState(restaurant.address.postalCode);
  const [country, setCountry] = React.useState(restaurant.address.country);
  const [latitude, setLatitude] = React.useState(
    restaurant.address.latitude !== undefined ? String(restaurant.address.latitude) : ''
  );
  const [longitude, setLongitude] = React.useState(
    restaurant.address.longitude !== undefined ? String(restaurant.address.longitude) : ''
  );

  // Business Information
  const [openingDate, setOpeningDate] = React.useState(
    restaurant.businessInfo?.openingDate
      ? restaurant.businessInfo.openingDate.slice(0, 10)
      : ''
  );
  const [seatingAreasCount, setSeatingAreasCount] = React.useState(
    restaurant.businessInfo?.seatingAreasCount !== undefined
      ? String(restaurant.businessInfo.seatingAreasCount)
      : ''
  );
  const [contactPerson, setContactPerson] = React.useState(
    restaurant.businessInfo?.contactPerson ?? ''
  );
  const [taxRegistrationNumber, setTaxRegistrationNumber] = React.useState(
    restaurant.businessInfo?.taxRegistrationNumber ?? ''
  );

  // Operating Hours & Branding
  const [operatingTimezone, setOperatingTimezone] = React.useState(
    restaurant.operatingTimezone || 'America/New_York'
  );
  const [operatingHours, setOperatingHours] = React.useState<DayOperatingHours[]>(() =>
    normalizeOperatingHours(restaurant.operatingHours)
  );
  const [primaryColor, setPrimaryColor] = React.useState(
    restaurant.branding?.primaryColor ?? '#2563EB'
  );
  const [secondaryColor, setSecondaryColor] = React.useState(
    restaurant.branding?.secondaryColor ?? '#8B5CF6'
  );

  const [saving, setSaving] = React.useState(false);
  const [uploadNotice, setUploadNotice] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleToggleDayClosed = (dayIndex: number) => {
    setOperatingHours((prev) =>
      prev.map((entry, idx) =>
        idx === dayIndex
          ? {
              ...entry,
              isClosed: !entry.isClosed,
              intervals:
                !entry.isClosed || entry.intervals.length > 0
                  ? entry.intervals
                  : [{ open: '09:00', close: '22:00' }],
            }
          : entry
      )
    );
  };

  const handleAddInterval = (dayIndex: number) => {
    setOperatingHours((prev) =>
      prev.map((entry, idx) =>
        idx === dayIndex
          ? { ...entry, intervals: [...entry.intervals, { open: '17:00', close: '22:00' }] }
          : entry
      )
    );
  };

  const handleRemoveInterval = (dayIndex: number, intervalIdx: number) => {
    setOperatingHours((prev) =>
      prev.map((entry, idx) =>
        idx === dayIndex
          ? {
              ...entry,
              intervals: entry.intervals.filter((_, i) => i !== intervalIdx),
            }
          : entry
      )
    );
  };

  const handleIntervalChange = (
    dayIndex: number,
    intervalIdx: number,
    field: 'open' | 'close',
    value: string
  ) => {
    setOperatingHours((prev) =>
      prev.map((entry, idx) =>
        idx === dayIndex
          ? {
              ...entry,
              intervals: entry.intervals.map((iv, i) =>
                i === intervalIdx ? { ...iv, [field]: value } : iv
              ),
            }
          : entry
      )
    );
  };

  const handleAssetUpload = async (assetType: 'logo' | 'cover', urlOrData: string) => {
    setUploadNotice(null);
    setErrorMsg(null);
    try {
      const res = await restaurantService.uploadBrandingMedia({
        assetType,
        imageDataOrUrl: urlOrData,
      });
      if (assetType === 'logo') {
        setLogo(res.upload.url);
      } else {
        setCoverImage(res.upload.url);
      }
      setUploadNotice(
        res.upload.storageMode === 'cloudinary'
          ? `${assetType} uploaded to Cloudinary.`
          : `${assetType} saved using local development placeholder.`
      );
      await onSaved();
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      await restaurantService.updateProfile({
        name,
        displayName: displayName || undefined,
        description: description || undefined,
        restaurantType,
        email,
        phone,
        website: website || undefined,
        logo: logo || undefined,
        coverImage: coverImage || undefined,
        operatingTimezone,
        address: {
          street,
          line2: line2 || undefined,
          city,
          state,
          postalCode,
          country,
          latitude: latitude ? Number(latitude) : undefined,
          longitude: longitude ? Number(longitude) : undefined,
        },
        businessInfo: {
          openingDate: openingDate || undefined,
          seatingAreasCount: seatingAreasCount ? Number(seatingAreasCount) : undefined,
          contactPerson: contactPerson || undefined,
          taxRegistrationNumber: taxRegistrationNumber || undefined,
        },
        operatingHours,
        branding: {
          primaryColor,
          secondaryColor,
          displayName: displayName || name,
          logoUrl: logo || undefined,
          coverImageUrl: coverImage || undefined,
        },
      });
      await onSaved();
      setSuccessMsg('Restaurant profile, hours, and branding saved successfully.');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-[#10B981]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}
      {uploadNotice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-[#2563EB]">
          {uploadNotice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
          {errorMsg}
        </div>
      )}

      {/* A. Basic Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#2563EB]" />
            A. Basic Information
          </CardTitle>
          <CardDescription>Public identity and contact details (/{restaurant.slug})</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Legal / Internal Name</label>
              <Input value={name} disabled={!canUpdate} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Public Display Name</label>
              <Input
                value={displayName}
                disabled={!canUpdate}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Category / Cuisine Type</label>
              <Input
                value={restaurantType}
                disabled={!canUpdate}
                onChange={(e) => setRestaurantType(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Restaurant Email</label>
              <Input
                type="email"
                value={email}
                disabled={!canUpdate}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Contact Phone</label>
              <Input value={phone} disabled={!canUpdate} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Website URL</label>
              <Input
                type="url"
                placeholder="https://yourrestaurant.com"
                value={website}
                disabled={!canUpdate}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Description</label>
              <Input
                value={description}
                disabled={!canUpdate}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* B. Address Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#10B981]" />
            B. Address Information
          </CardTitle>
          <CardDescription>Physical venue location and optional map coordinates</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Address Line 1</label>
              <Input value={street} disabled={!canUpdate} onChange={(e) => setStreet(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Address Line 2</label>
              <Input value={line2} disabled={!canUpdate} onChange={(e) => setLine2(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">City</label>
              <Input value={city} disabled={!canUpdate} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">State</label>
              <Input value={state} disabled={!canUpdate} onChange={(e) => setState(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Postal Code</label>
              <Input
                value={postalCode}
                disabled={!canUpdate}
                onChange={(e) => setPostalCode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Country</label>
              <Input
                value={country}
                disabled={!canUpdate}
                onChange={(e) => setCountry(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Latitude (Optional)</label>
              <Input
                type="number"
                step="any"
                placeholder="30.2672"
                value={latitude}
                disabled={!canUpdate}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Longitude (Optional)</label>
              <Input
                type="number"
                step="any"
                placeholder="-97.7431"
                value={longitude}
                disabled={!canUpdate}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* C. Business Information */}
      <Card>
        <CardHeader>
          <CardTitle>C. Business Information</CardTitle>
          <CardDescription>Operational metadata and tax registration details</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Opening Date</label>
            <Input
              type="date"
              value={openingDate}
              disabled={!canUpdate}
              onChange={(e) => setOpeningDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Seating Areas</label>
            <Input
              type="number"
              min={1}
              value={seatingAreasCount}
              disabled={!canUpdate}
              onChange={(e) => setSeatingAreasCount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Contact Person</label>
            <Input
              value={contactPerson}
              disabled={!canUpdate}
              onChange={(e) => setContactPerson(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Tax Registration (Optional)</label>
            <Input
              value={taxRegistrationNumber}
              disabled={!canUpdate}
              onChange={(e) => setTaxRegistrationNumber(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* D. Operating Hours */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#F97316]" />
              D. Operating Hours
            </CardTitle>
            <CardDescription>
              Configure daily shifts, split hours, and closed days in your local timezone
            </CardDescription>
          </div>
          <div className="w-full sm:w-56">
            <Input
              value={operatingTimezone}
              disabled={!canUpdate}
              onChange={(e) => setOperatingTimezone(e.target.value)}
              placeholder="America/New_York"
              aria-label="Operating timezone"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {operatingHours.map((dayEntry, dayIdx) => (
            <div
              key={dayEntry.day}
              className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/70 p-3.5 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex items-center gap-3 sm:w-44">
                <span className="w-24 text-xs font-bold text-[#111827]">{dayEntry.day}</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#64748B]">
                  <input
                    type="checkbox"
                    disabled={!canUpdate}
                    checked={dayEntry.isClosed}
                    onChange={() => handleToggleDayClosed(dayIdx)}
                    className="h-4 w-4 rounded border-[#E5E7EB]"
                  />
                  Closed
                </label>
              </div>

              <div className="flex-1 space-y-2">
                {dayEntry.isClosed ? (
                  <Badge variant="neutral">Closed all day</Badge>
                ) : (
                  dayEntry.intervals.map((iv, ivIdx) => (
                    <div key={ivIdx} className="flex flex-wrap items-center gap-2">
                      <Input
                        type="time"
                        disabled={!canUpdate}
                        value={iv.open}
                        onChange={(e) =>
                          handleIntervalChange(dayIdx, ivIdx, 'open', e.target.value)
                        }
                        className="h-9 w-32"
                      />
                      <span className="text-xs text-[#64748B]">to</span>
                      <Input
                        type="time"
                        disabled={!canUpdate}
                        value={iv.close}
                        onChange={(e) =>
                          handleIntervalChange(dayIdx, ivIdx, 'close', e.target.value)
                        }
                        className="h-9 w-32"
                      />
                      {canUpdate && dayEntry.intervals.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveInterval(dayIdx, ivIdx)}
                          className="text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {canUpdate && !dayEntry.isClosed && dayEntry.intervals.length < 3 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddInterval(dayIdx)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Shift
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* E. Restaurant Branding */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-[#8B5CF6]" />
            E. Restaurant Branding
          </CardTitle>
          <CardDescription>
            Customize colors, logo, and cover image shown on QR cards and customer pages
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">Primary Brand Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canUpdate}
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-11 w-12 cursor-pointer rounded-xl border border-[#E5E7EB] bg-white p-1"
                  />
                  <Input
                    value={primaryColor}
                    disabled={!canUpdate}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">
                  Secondary Brand Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canUpdate}
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="h-11 w-12 cursor-pointer rounded-xl border border-[#E5E7EB] bg-white p-1"
                  />
                  <Input
                    value={secondaryColor}
                    disabled={!canUpdate}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Logo Image URL</label>
              <div className="flex gap-2">
                <Input
                  value={logo}
                  disabled={!canUpdate}
                  onChange={(e) => setLogo(e.target.value)}
                />
                {canUpdate && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleAssetUpload('logo', logo)}
                  >
                    <ImagePlus className="h-4 w-4" />
                    Apply
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Cover Image URL</label>
              <div className="flex gap-2">
                <Input
                  value={coverImage}
                  disabled={!canUpdate}
                  onChange={(e) => setCoverImage(e.target.value)}
                />
                {canUpdate && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleAssetUpload('cover', coverImage)}
                  >
                    <ImagePlus className="h-4 w-4" />
                    Apply
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Live Branded Preview Card */}
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
              <div
                className="relative h-28 w-full overflow-hidden bg-[#F8FAFC]"
                style={{ borderBottom: `3px solid ${primaryColor}` }}
              >
                {coverImage && (
                  <Image
                    src={coverImage}
                    alt="Cover preview"
                    fill
                    className="object-cover"
                  />
                )}
              </div>
              <div className="flex items-center gap-3 p-4">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                  {logo && <Image src={logo} alt="Logo preview" fill className="object-contain p-1" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#111827]">
                    {displayName || name}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: primaryColor }}
                    />
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: secondaryColor }}
                    />
                    <span className="text-[11px] text-[#64748B]">{restaurantType}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {canUpdate && (
        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving Profile...' : 'Save Restaurant Profile'}
          </Button>
        </div>
      )}
    </form>
  );
}

export default function RestaurantProfilePage() {
  const queryClient = useQueryClient();
  const { activeMembership, hasPermission } = useAuth();
  const canUpdate = hasPermission(PERMISSIONS.RESTAURANT_UPDATE);

  const { data: restaurant, isLoading, error, refetch } = useQuery({
    queryKey: ['restaurant', 'profile', activeMembership?.restaurantId],
    queryFn: () => restaurantService.getProfile(),
    enabled: Boolean(activeMembership?.restaurantId),
  });

  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.OWNER, USER_ROLES.MANAGER]}
      requiredPermissions={[PERMISSIONS.RESTAURANT_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Restaurant Profile"
          description="Manage basic details, address, business registration, operating hours, and branding."
          badge={
            restaurant && (
              <StatusBadge
                status={restaurant.status === 'ACTIVE' ? 'available' : 'cancelled'}
                label={restaurant.status}
              />
            )
          }
        />

        {isLoading ? (
          <LoadingState label="Loading restaurant profile..." />
        ) : error || !restaurant ? (
          <ErrorState
            message={error ? extractApiErrorMessage(error) : 'Could not load restaurant profile'}
            onRetry={() => void refetch()}
          />
        ) : (
          <RestaurantProfileForm
            key={restaurant._id}
            restaurant={restaurant}
            canUpdate={canUpdate}
            onSaved={async () => {
              await queryClient.invalidateQueries({ queryKey: ['restaurant', 'profile'] });
            }}
          />
        )}
      </div>
    </ProtectedRoute>
  );
}
