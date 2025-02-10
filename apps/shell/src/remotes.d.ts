// TypeScript module declarations for Module Federation remote modules.
// These satisfy the TypeScript compiler when importing from federated remotes.

declare module 'mfe_app1/App' {
  import { ComponentType } from 'react';
  const App: ComponentType;
  export default App;
}

declare module 'mfe_app2/App' {
  import { ComponentType } from 'react';
  const App: ComponentType;
  export default App;
}

declare module 'mfe_app3/App' {
  import { ComponentType } from 'react';
  const App: ComponentType;
  export default App;
}
