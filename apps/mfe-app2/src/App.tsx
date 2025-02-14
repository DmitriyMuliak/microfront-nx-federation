import React from 'react';

const App: React.FC = () => {
  return (
    <div
      style={{
        padding: '12px 16px',
        background: '#e8fdf0',
        borderRadius: '4px',
        borderLeft: '4px solid #4caf50',
      }}
    >
      <strong>Hello from App 2</strong>
      <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: '#555' }}>
        Microfrontend: mfe-app2 — running on port 3002
      </p>
    </div>
  );
};

export default App;
