import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  Select,
  SelectField,
  SheetContent,
  toast,
} from '@crm/ui';
import {
  DASHBOARD_COMPARISONS,
  DASHBOARD_COMPARISON_LABELS,
  DASHBOARD_RANGES,
  DASHBOARD_RANGE_LABELS,
  DASHBOARD_WIDGETS,
  MAX_DASHBOARD_KPIS,
  dashboardSettingsSchema,
  type DashboardKpi,
  type DashboardPreference,
  type DashboardSettings,
  type DashboardView,
  type DashboardWidget,
  type DashboardWidgetSize,
} from '@crm/contracts';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { preferencesOptions, savePreferences } from './dashboard-api';
import { kpis } from './dashboard-kpis';
import {
  availableViews,
  canUseKpi,
  canUseWidget,
  defaultLayouts,
  kpisFor,
  layoutFor,
  views,
  widgets,
} from './dashboard-layout';
import { ReorderList } from './reorder-list';

const sizeLabels: Record<DashboardWidgetSize, string> = {
  4: 'Third',
  6: 'Half',
  8: 'Two thirds',
  12: 'Full width',
};
const nothingSaved: DashboardSettings = {
  view: null,
  range: null,
  compare: null,
  layouts: {},
  kpis: {},
};
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export function CustomizeSheet({
  context,
  view,
  saved,
  returnFocus,
  close,
}: {
  context: CollaborationContext;
  view: DashboardView;
  saved: DashboardPreference;
  returnFocus: HTMLElement | null;
  close: () => void;
}) {
  const client = useQueryClient();
  const { permissions } = context.access;
  // The draft and the revision it started from stay together.
  const [revision] = useState(saved.revision);
  const [settings, setSettings] = useState(saved.settings ?? nothingSaved);
  const layout = layoutFor(view, settings, permissions);
  const selectedKpis = kpisFor(view, settings, permissions);
  const usual = {
    layout: layoutFor(view, null, permissions),
    kpis: kpisFor(view, null, permissions),
  };
  const sizeOf = (id: DashboardWidget): DashboardWidgetSize =>
    layout.find((item) => item.id === id)?.size ??
    defaultLayouts[view].find((item) => item.id === id)?.size ??
    widgets[id].sizes[0]!;
  const setLayout = (next: typeof layout) =>
    setSettings((current) => ({
      ...current,
      layouts: { ...current.layouts, [view]: next },
    }));
  const setKpis = (next: DashboardKpi[]) =>
    setSettings((current) => ({
      ...current,
      kpis: { ...current.kpis, [view]: next },
    }));
  const save = useMutation({
    mutationFn: () => {
      // An unchanged layout is not stored, so it follows later improvements.
      const layouts = { ...settings.layouts, [view]: layout };
      const kpis = { ...settings.kpis, [view]: selectedKpis };
      if (same(layout, usual.layout)) delete layouts[view];
      if (same(selectedKpis, usual.kpis)) delete kpis[view];
      return savePreferences(context, {
        revision,
        settings: {
          ...settings,
          layouts,
          kpis,
        },
      });
    },
    onSuccess: (preference) => {
      client.setQueryData(preferencesOptions(context).queryKey, preference);
      close();
      toast.success('Dashboard saved');
    },
    // Another tab may have saved. Reopening then starts from that version.
    onError: () => client.invalidateQueries(preferencesOptions(context)),
  });
  const setDefault = (name: 'view' | 'range' | 'compare') => (value: string) =>
    setSettings((current) => {
      const next = dashboardSettingsSchema.safeParse({
        ...current,
        [name]: value || null,
      });
      return next.success ? next.data : current;
    });
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && close()}>
      <SheetContent
        side="right"
        closeLabel="Close without saving"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus?.focus();
        }}
      >
        <header className="ui-sheet-header">
          <DialogTitle>Customize {views[view].title.toLowerCase()}</DialogTitle>
          <DialogDescription>
            Only you see these changes, in this workspace.
          </DialogDescription>
        </header>
        <div className="ui-sheet-body dash-customize">
          <section aria-labelledby="customize-widgets">
            <h3 id="customize-widgets">Widgets</h3>
            <ReorderList
              label="Widgets"
              items={DASHBOARD_WIDGETS.filter((id) =>
                canUseWidget(id, permissions),
              ).map((id) => ({ id, ...widgets[id] }))}
              selected={layout.map(({ id }) => id)}
              onChange={(ids) =>
                setLayout(ids.map((id) => ({ id, size: sizeOf(id) })))
              }
              extra={(id) =>
                widgets[id].sizes.length > 1 && (
                  <Select
                    aria-label={`Width of ${widgets[id].title}`}
                    value={sizeOf(id)}
                    options={widgets[id].sizes.map((size) => ({
                      value: size,
                      label: sizeLabels[size],
                    }))}
                    onValueChange={(value) =>
                      setLayout(
                        layout.map((item) =>
                          item.id === id
                            ? {
                                id,
                                size: Number(value) as DashboardWidgetSize,
                              }
                            : item,
                        ),
                      )
                    }
                  />
                )
              }
            />
          </section>
          {layout.some(({ id }) => id === 'kpis') && (
            <section aria-labelledby="customize-kpis">
              <h3 id="customize-kpis">Key numbers</h3>
              <p>Choose one to {MAX_DASHBOARD_KPIS}.</p>
              <ReorderList
                label="Key numbers"
                max={MAX_DASHBOARD_KPIS}
                items={(Object.keys(kpis) as DashboardKpi[])
                  .filter((id) => canUseKpi(id, permissions))
                  .map((id) => ({ id, title: kpis[id].label }))}
                selected={selectedKpis}
                onChange={(next) => next.length && setKpis(next)}
              />
            </section>
          )}
          <section aria-labelledby="customize-start">
            <h3 id="customize-start">When you open Home</h3>
            <div className="dash-defaults">
              <SelectField
                label="View"
                value={settings.view ?? ''}
                placeholder="Usual for my role"
                options={availableViews(permissions).map((value) => ({
                  value,
                  label: views[value].tab,
                }))}
                onValueChange={setDefault('view')}
              />
              <SelectField
                label="Period"
                value={settings.range ?? ''}
                placeholder="Last 30 days"
                options={DASHBOARD_RANGES.filter(
                  (value) => value !== 'custom' && value !== 'last30',
                ).map((value) => ({
                  value,
                  label: DASHBOARD_RANGE_LABELS[value],
                }))}
                onValueChange={setDefault('range')}
              />
              <SelectField
                label="Compare with"
                value={settings.compare ?? ''}
                placeholder={DASHBOARD_COMPARISON_LABELS.period}
                options={DASHBOARD_COMPARISONS.filter(
                  (value) => value !== 'period',
                ).map((value) => ({
                  value,
                  label: DASHBOARD_COMPARISON_LABELS[value],
                }))}
                onValueChange={setDefault('compare')}
              />
            </div>
          </section>
          <AuthFeedback error={save.error} />
        </div>
        <footer className="ui-sheet-footer">
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
          <Button variant="secondary" disabled={save.isPending} onClick={close}>
            Cancel
          </Button>
          <Button
            variant="ghost"
            disabled={
              save.isPending ||
              (same(layout, usual.layout) && same(selectedKpis, usual.kpis))
            }
            onClick={() => {
              setLayout(usual.layout);
              setKpis(usual.kpis);
            }}
          >
            Restore defaults
          </Button>
        </footer>
      </SheetContent>
    </Dialog>
  );
}
