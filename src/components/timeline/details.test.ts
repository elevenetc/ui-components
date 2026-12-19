import { describe, expect, it } from 'vitest';
import { composeTimeline } from './model.ts';
import { renderDetailsHtml } from './render.ts';

describe('node metadata', () => {
  const withMetadata = (metadata: unknown) =>
    composeTimeline([{ nodes: [{ name: 'a', start: 0, end: 1, metadata } as never] }]);

  it('accepts a missing or string-valued metadata object', () => {
    expect(() => withMetadata(undefined)).not.toThrow();
    expect(() => withMetadata({ region: 'eu-west-1', '': '' })).not.toThrow();
  });

  it('rejects non-objects and non-string values, naming the node and key', () => {
    expect(() => withMetadata('x')).toThrow('Track #0, node #0 "a": metadata must be an object of strings');
    expect(() => withMetadata(null)).toThrow(TypeError);
    expect(() => withMetadata(['x'])).toThrow(TypeError);
    expect(() => withMetadata({ cpu: 4 })).toThrow('metadata "cpu" must be a string, got number');
  });
});

describe('renderDetailsHtml', () => {
  it('renders name, time range and metadata entries in input order', () => {
    expect(renderDetailsHtml({ name: 'Downloading', from: '0:25', to: '1:05', metadata: { b: '2', a: '1' } })).toBe(
      '<h3 data-details-title>Downloading</h3>' +
        '<p data-details-times>0:25 – 1:05</p>' +
        '<dl data-metadata><div data-entry><dt>b</dt><dd>2</dd></div><div data-entry><dt>a</dt><dd>1</dd></div></dl>',
    );
  });

  it('says so when there is no metadata', () => {
    const none = '<p data-details-none>No metadata</p>';
    expect(renderDetailsHtml({ name: 'a', from: '0', to: '1' })).toContain(none);
    expect(renderDetailsHtml({ name: 'a', from: '0', to: '1', metadata: {} })).toContain(none);
  });

  it('escapes name, times, keys and values', () => {
    const html = renderDetailsHtml({ name: '<n>', from: '<f>', to: '<t>', metadata: { '<k>': '<v>' } });
    expect(html).not.toMatch(/<[nftkv]>/);
    expect(html).toContain('<dt>&lt;k&gt;</dt><dd>&lt;v&gt;</dd>');
  });
});
