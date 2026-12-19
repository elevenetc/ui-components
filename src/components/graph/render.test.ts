import { describe, expect, it } from 'vitest';
import { applyGraphData, layoutGraph } from './model.ts';
import { renderGraphHtml } from './render.ts';

const render = () =>
  renderGraphHtml(
    applyGraphData(
      layoutGraph({
        groups: [
          { id: 'g', title: 'A <b>', col: 0, row: 0, nodes: [{ id: 'a', label: 'x"y', badge: { text: 'W', color: 'red' } }, 'b'] },
          { id: 'm', col: 1, row: 0, muted: true, nodes: ['c'] },
        ],
        edges: [
          { from: 'a', to: 'b', label: '<1s>' },
          { from: 'a', to: 'c', style: 'dashed' },
        ],
      }),
      { nodes: { b: { state: 'error' } }, edges: { 'a->b': { state: 'error' } } }
    )
  );

describe('renderGraphHtml', () => {
  it('escapes user text', () => {
    const html = render();
    expect(html).toContain('aria-label="A &lt;b&gt;"');
    expect(html).toContain('>x&quot;y</span>');
    expect(html).toContain('>&lt;1s&gt;</span>');
  });

  it('renders states, badges and dashed edges as data attributes', () => {
    const html = render();
    expect(html).toContain('data-node="b" data-state="error"');
    expect(html).toContain('<span data-badge style="--graph-badge-bg:red">W</span>');
    expect(html).toContain('data-edge="a-&gt;c" data-state="muted" data-dashed');
    expect(html).toContain('data-group="m" data-muted');
  });

  it('renders node colour as a CSS variable and selection as an attribute', () => {
    const html = renderGraphHtml(
      applyGraphData(layoutGraph({ groups: [{ id: 'g', col: 0, row: 0, color: '#abc', nodes: ['n'] }] }), {
        nodes: { n: { selected: true } },
      })
    );
    expect(html).toContain('data-node="n" data-colored data-selected ');
    expect(html).toContain(';--node-color:#abc">');
  });

  it('paints muted edges first and error edges last', () => {
    const html = render();
    expect(html.indexOf('data-edge="a-&gt;c"')).toBeLessThan(html.indexOf('data-edge="a-&gt;b"'));
  });

  it('renders no title box for untitled groups', () => {
    expect(render().match(/data-group-title/g)).toHaveLength(1);
  });
});
