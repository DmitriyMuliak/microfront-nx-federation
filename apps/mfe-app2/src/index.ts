// Dynamic import is required for Module Federation to work correctly.
// Webpack needs to initialize the shared scope before executing app code.
import('./bootstrap').catch(console.error);
