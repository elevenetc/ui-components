import { tabs, type DemoTab } from './tabs.ts';
import { mountThemeSwitch } from './theme.ts';

const nav = document.getElementById('tabs')!;
const content = document.getElementById('content')!;
let renderId = 0;

function tabFromUrl(): DemoTab {
  const id = new URLSearchParams(location.search).get('tab');
  return tabs.find((tab) => tab.id === id) ?? tabs[0]!;
}

function tabUrl(tab: DemoTab): string {
  const url = new URL(location.href);
  url.searchParams.set('tab', tab.id);
  return url.toString();
}

function renderNav(active: DemoTab): void {
  nav.replaceChildren(
    ...tabs.map((tab) => {
      const link = document.createElement('a');
      link.href = tabUrl(tab);
      link.textContent = tab.title;
      if (tab === active) link.setAttribute('aria-current', 'page');
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return; // new tab/window
        event.preventDefault();
        if (tab === tabFromUrl()) return;
        history.pushState(null, '', tabUrl(tab));
        void render();
      });
      return link;
    })
  );
}

async function render(): Promise<void> {
  const tab = tabFromUrl();
  // Canonical URL: missing or unknown ?tab= becomes the resolved tab without adding a history entry
  if (new URLSearchParams(location.search).get('tab') !== tab.id) history.replaceState(null, '', tabUrl(tab));
  renderNav(tab);
  document.title = `${tab.title} · UI components`;

  const id = ++renderId;
  const page = await tab.load();
  if (id !== renderId) return; // a newer navigation won while this tab was loading
  content.replaceChildren();
  page.mount(content);
}

mountThemeSwitch(document.getElementById('theme') as HTMLButtonElement);
addEventListener('popstate', () => void render());
void render();
