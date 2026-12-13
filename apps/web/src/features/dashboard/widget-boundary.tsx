import { Component, type ReactNode } from 'react';
import { Button } from '@crm/ui';

/** A widget that breaks says so in its own place. The others keep working. */
export class WidgetBoundary extends Component<
  { title: string; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="dash-widget" aria-label={this.props.title}>
        <div className="dash-error" role="alert">
          <p>{this.props.title} could not be shown.</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => this.setState({ failed: false })}
          >
            Try again
          </Button>
        </div>
      </section>
    );
  }
}
