'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, PlusCircle, QrCode } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { PageHeader } from '@/components/common/page-header';
import { OwnerLayout } from '@/components/layouts/owner-layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { diningSectionsService } from '@/services/dining-sections.service';
import { tablesService } from '@/services/tables.service';

const createTableSchema = z.object({
  tableNumber: z
    .string()
    .trim()
    .min(1, 'Table number is required')
    .max(24, 'Table number cannot exceed 24 characters'),
  displayName: z.string().trim().max(60, 'Display name cannot exceed 60 characters').optional(),
  capacity: z
    .number({ message: 'Capacity must be a number' })
    .int('Capacity must be a whole number')
    .min(1, 'Minimum capacity is 1 seat')
    .max(50, 'Maximum capacity is 50 seats'),
  floor: z.string().trim().min(1, 'Floor is required').max(60, 'Floor name too long'),
  sectionId: z.string().optional(),
  description: z.string().trim().max(300, 'Description too long').optional(),
});

type CreateTableFormValues = z.infer<typeof createTableSchema>;

export default function OwnerCreateTablePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const sectionsQuery = useQuery({
    queryKey: ['dining-sections'],
    queryFn: () => diningSectionsService.listSections(),
  });

  const sections = React.useMemo(
    () => (sectionsQuery.data ?? []).filter((section) => section.isActive),
    [sectionsQuery.data]
  );

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CreateTableFormValues>({
    resolver: zodResolver(createTableSchema),
    defaultValues: {
      tableNumber: '',
      displayName: '',
      capacity: 4,
      floor: 'Ground Floor',
      sectionId: '',
      description: '',
    },
  });

  const [selectedSectionId, setSelectedSectionId] = React.useState('');

  const createMutation = useMutation({
    mutationFn: (values: CreateTableFormValues) =>
      tablesService.createTable({
        tableNumber: values.tableNumber,
        displayName: values.displayName || undefined,
        capacity: values.capacity,
        floor: values.floor,
        sectionId: values.sectionId || undefined,
        description: values.description || undefined,
      }),
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-tables'] }),
        queryClient.invalidateQueries({ queryKey: ['table-floors'] }),
        queryClient.invalidateQueries({ queryKey: ['dining-sections'] }),
      ]);
      router.push(`/owner/tables/${created.id}`);
    },
    onError: (err) => {
      setSubmitError(extractApiErrorMessage(err));
    },
  });

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.TABLES_CREATE]}>
      <OwnerLayout>
        <div className="mx-auto max-w-3xl space-y-6">
          <PageHeader
            title="Create Dining Table"
            description="Add a new table with seating capacity, floor placement, and an automatic secure QR code."
            actions={
              <Link href={APP_ROUTES.OWNER_TABLES}>
                <Button variant="outline">
                  <ArrowLeft className="h-4 w-4" />
                  Back to Tables
                </Button>
              </Link>
            }
          />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <PlusCircle className="h-5 w-5 text-[#2563EB]" />
                Table Details
              </CardTitle>
              <CardDescription>
                A cryptographically random, single-table QR token will be issued on save.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSubmit((values) => {
                  setSubmitError(null);
                  createMutation.mutate(values);
                })}
                className="space-y-5"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Table Number *
                    </label>
                    <Input placeholder="e.g. T-12 or VIP-1" {...register('tableNumber')} />
                    {errors.tableNumber && (
                      <p className="text-xs text-[#EF4444]">{errors.tableNumber.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Display Name
                    </label>
                    <Input
                      placeholder="Defaults to Table <number>"
                      {...register('displayName')}
                    />
                    {errors.displayName && (
                      <p className="text-xs text-[#EF4444]">{errors.displayName.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Seating Capacity *
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      {...register('capacity', { valueAsNumber: true })}
                    />
                    {errors.capacity && (
                      <p className="text-xs text-[#EF4444]">{errors.capacity.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Floor / Area *
                    </label>
                    <Input placeholder="e.g. Ground Floor, Rooftop" {...register('floor')} />
                    {errors.floor && (
                      <p className="text-xs text-[#EF4444]">{errors.floor.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111827]">
                    Dining Section (Optional)
                  </label>
                  <select
                    value={selectedSectionId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      setSelectedSectionId(nextId);
                      setValue('sectionId', nextId);
                      const matched = sections.find((section) => section.id === nextId);
                      if (matched) {
                        setValue('floor', matched.floor);
                      }
                    }}
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  >
                    <option value="">Unassigned / General Floor</option>
                    {sections.map((section) => (
                      <option key={section.id} value={section.id}>
                        {section.name} — {section.floor}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111827]">
                    Notes / Placement Description
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Corner booth near acoustic panel, stroller friendly..."
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                    {...register('description')}
                  />
                  {errors.description && (
                    <p className="text-xs text-[#EF4444]">{errors.description.message}</p>
                  )}
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/60 p-3.5 text-xs text-[#1E3A8A]">
                  <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>
                    Every newly created table receives QR version 1 immediately. You can preview,
                    download PNG/SVG, or print branded table tent cards right after saving.
                  </span>
                </div>

                {submitError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#EF4444]">
                    {submitError}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <Link href={APP_ROUTES.OWNER_TABLES}>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </Link>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? 'Creating Table...' : 'Create Table & Issue QR'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </OwnerLayout>
    </ProtectedRoute>
  );
}
