import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WagmiProvider } from 'wagmi';
import { App } from './App';
import { SiteContext, loadSite } from './config';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
loadSite().then((site) => root.render(
  <StrictMode>
    <SiteContext value={site}>
      <WagmiProvider config={site.wagmi}>
        <QueryClientProvider client={new QueryClient()}>
          <App />
        </QueryClientProvider>
      </WagmiProvider>
    </SiteContext>
  </StrictMode>,
), (error: unknown) => {
  console.error(error);
  root.render(
    <main className="wrap load-error">
      <h1>Unable to load the site settings</h1>
      <p>The file shrinks.config.json is missing or not valid. Reload the page to try again.</p>
      <button className="button" onClick={() => location.reload()}>Reload page</button>
    </main>,
  );
});
