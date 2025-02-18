import React from 'react';

const App: React.FC = () => {
  return (
    <div
      style={{
        padding: '12px 16px',
        background: '#fdf3e8',
        borderRadius: '4px',
        borderLeft: '4px solid #ff9800',
      }}
    >
      <strong>Hello from App 3</strong>
      <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: '#555' }}>
        Microfrontend: mfe-app3 — running on port 3003
      </p>
    </div>
  );
};

export default App;
