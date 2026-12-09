import { useQuery } from '@tanstack/react-query';
import { Button, Skeleton } from '@crm/ui';
import {
  Check,
  CircleAlert,
  Database,
  LoaderCircle,
  Radio,
  RefreshCw,
  Server,
} from 'lucide-react';
import { getReadiness } from './api';

export function ServiceHealth() {
  const { data, isError, isPending, isFetching, refetch } = useQuery({
    queryKey: ['system', 'readiness'],
    queryFn: ({ signal }) => getReadiness(signal),
    retry: false,
    refetchInterval: 30_000,
  });
  const title = isError
    ? 'Unable to check services'
    : isPending
      ? 'Checking connections'
      : data.status === 'ok'
        ? 'Everything is connected'
        : 'Some services need attention';
  const rows = [
    {
      name: 'API',
      description: 'Application server',
      icon: Server,
      state: isError ? 'down' : data ? 'up' : undefined,
    },
    {
      name: 'PostgreSQL',
      description: 'Workspace database',
      icon: Database,
      state: isError ? undefined : data?.dependencies.database,
    },
    {
      name: 'Redis',
      description: 'Background services',
      icon: Radio,
      state: isError ? undefined : data?.dependencies.redis,
    },
  ];

  return (
    <section className="health-panel" aria-labelledby="health-title">
      <div className="panel-heading">
        <h2 id="health-title">System health</h2>
        <span className="small-label">Local environment</span>
      </div>
      <div className="health-summary" role="status" aria-live="polite">
        <span
          className={`health-symbol ${!isError && data?.status === 'ok' ? 'healthy' : ''}`}
        >
          {isPending ? (
            <LoaderCircle size={20} className="spin" aria-hidden="true" />
          ) : !isError && data?.status === 'ok' ? (
            <Check size={20} />
          ) : (
            <CircleAlert size={20} />
          )}
        </span>
        <div>
          <h3>{title}</h3>
          <p>
            {isError
              ? 'Start the local API, then try again.'
              : isPending
                ? 'Contacting your local services…'
                : data.status === 'ok'
                  ? 'Your development environment is ready.'
                  : 'Start the unavailable services, then retry.'}
          </p>
        </div>
      </div>
      <ul className="service-list">
        {rows.map(({ name, description, icon: Icon, state }) => (
          <li key={name}>
            <span className="service-icon">
              <Icon size={18} aria-hidden="true" />
            </span>
            <div className="service-name">
              <span>{name}</span>
              <span>{description}</span>
            </div>
            <span className={`service-state ${state ?? 'unknown'}`}>
              {isPending ? (
                <Skeleton className="service-state-skeleton" />
              ) : state === 'up' ? (
                'Connected'
              ) : state === 'down' ? (
                'Unavailable'
              ) : (
                'Unknown'
              )}
            </span>
          </li>
        ))}
      </ul>
      <div className="health-footer">
        <span>
          {data && !isError
            ? `Checked ${new Date(data.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : 'Checks every 30 seconds'}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw
            size={14}
            className={isFetching ? 'spin' : ''}
            aria-hidden="true"
          />
          {isFetching ? 'Checking…' : 'Check again'}
        </Button>
      </div>
    </section>
  );
}
