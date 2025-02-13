import React from 'react';

const App: React.FC = () => {
  return (
    <div
      style={{
        padding: '12px 16px',
        background: '#e8f4fd',
        borderRadius: '4px',
        borderLeft: '4px solid #2196f3',
      }}
    >
      <strong>Hello from App 1</strong>
      <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: '#555' }}>
        Microfrontend: mfe-app1 — running on port 3001
      </p>
    </div>
  );
};

export default App;
