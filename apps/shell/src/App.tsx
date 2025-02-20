import React, { Suspense, lazy } from 'react';

// Lazily load each remote microfrontend.
// The import paths map to the remotes declared in webpack.config.js.
const RemoteApp1 = lazy(() => import('mfe_app1/App'));
const RemoteApp2 = lazy(() => import('mfe_app2/App'));
const RemoteApp3 = lazy(() => import('mfe_app3/App'));

const LoadingFallback: React.FC<{ name: string }> = ({ name }) => (
  <div style={{ padding: '16px', color: '#666' }}>Loading {name}...</div>
);

class ErrorBoundary extends React.Component<
  { name: string; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { name: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '16px', color: '#c00', background: '#fee' }}>
          Failed to load {this.props.name}. Ensure the remote is running.
        </div>
      );
    }
    return this.props.children;
  }
}

const App: React.FC = () => {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '24px' }}>
      <header style={{ borderBottom: '2px solid #eee', marginBottom: '24px' }}>
        <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Shell Application</h1>
        <p style={{ margin: '8px 0 0', color: '#555' }}>Microfrontend Host — Module Federation</p>
      </header>

      <main style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <section style={{ border: '1px solid #ddd', borderRadius: '6px', padding: '16px' }}>
          <h2 style={{ marginTop: 0, fontSize: '1rem', color: '#333' }}>Remote: mfe-app1</h2>
          <Suspense fallback={<LoadingFallback name="App 1" />}>
            <RemoteApp1 />
          </Suspense>
        </section>

        <section style={{ border: '1px solid #ddd', borderRadius: '6px', padding: '16px' }}>
          <h2 style={{ marginTop: 0, fontSize: '1rem', color: '#333' }}>Remote: mfe-app2</h2>
          <Suspense fallback={<LoadingFallback name="App 2" />}>
            <RemoteApp2 />
          </Suspense>
        </section>

        <section style={{ border: '1px solid #ddd', borderRadius: '6px', padding: '16px' }}>
          <h2 style={{ marginTop: 0, fontSize: '1rem', color: '#333' }}>Remote: mfe-app3</h2>
          <Suspense fallback={<LoadingFallback name="App 3" />}>
            <RemoteApp3 />
          </Suspense>
        </section>
      </main>
    </div>
  );
};

export default App;
