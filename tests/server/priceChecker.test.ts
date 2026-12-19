import { describe, it, expect } from 'vitest';
import { extractJsonLd, findStructuredPrice } from '../../server/prices/structured';
import { blocksEverything, isAllowed, parseRobots } from '../../server/prices/robots';
import { HostThrottle, PriceChecker, isPriceWatchEnabled } from '../../server/prices/checker';
import { isPrivateAddress, readCapped, type LookupFn } from '../../server/prices/safeFetch';

// Tests never touch real DNS: every name resolves to a documentation-safe public address
// unless a test says otherwise.
const publicLookup: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }];

const page = (jsonLd: unknown) =>
  `<html><head><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body>Price: $999.99</body></html>`;

describe('structured data extraction', () => {
  it('finds nothing in a page with no structured data', () => {
    // The visible "$249.99" is deliberately ignored: reading the layout is
    // scraping, which this does not do.
    expect(findStructuredPrice('<html><body><span>$249.99</span></body></html>')).toBeNull();
  });

  it('reads a price and currency from a Product offer', () => {
    const html = page({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Table Saw',
      offers: { '@type': 'Offer', price: '899.00', priceCurrency: 'USD' },
    });

    expect(findStructuredPrice(html)).toEqual({ amount: 899, currency: 'USD' });
  });

  it('accepts a numeric price', () => {
    const html = page({ '@type': 'Product', offers: { price: 149.5 } });
    expect(findStructuredPrice(html)?.amount).toBe(149.5);
  });

  it('strips currency symbols and thousands separators', () => {
    const html = page({ '@type': 'Product', offers: { price: '$1,299.00' } });
    expect(findStructuredPrice(html)?.amount).toBe(1299);
  });

  it('takes the lowest of several offers', () => {
    const html = page({
      '@type': 'Product',
      offers: [{ price: '950.00' }, { price: '899.00' }, { price: '1100.00' }],
    });

    expect(findStructuredPrice(html)?.amount).toBe(899);
  });

  it('reads lowPrice from an aggregate offer', () => {
    const html = page({
      '@type': 'Product',
      offers: { '@type': 'AggregateOffer', lowPrice: '799.00', highPrice: '999.00' },
    });

    expect(findStructuredPrice(html)?.amount).toBe(799);
  });

  it('looks inside an @graph container', () => {
    const html = page({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'BreadcrumbList' },
        { '@type': 'Product', offers: { price: '425.00' } },
      ],
    });

    expect(findStructuredPrice(html)?.amount).toBe(425);
  });

  it('ignores blocks that are not products', () => {
    const html = page({ '@type': 'Organization', offers: { price: '1.00' } });
    expect(findStructuredPrice(html)).toBeNull();
  });

  it('survives malformed JSON without giving up on the rest', () => {
    const html =
      '<script type="application/ld+json">{ not json </script>' +
      page({ '@type': 'Product', offers: { price: '55.00' } });

    expect(findStructuredPrice(html)?.amount).toBe(55);
  });

  it('extracts several blocks', () => {
    const html = page({ '@type': 'Product' }) + page({ '@type': 'WebPage' });
    expect(extractJsonLd(html)).toHaveLength(2);
  });

  it('ignores a negative price', () => {
    const html = page({ '@type': 'Product', offers: { price: '-10.00' } });
    expect(findStructuredPrice(html)).toBeNull();
  });
});

describe('robots.txt', () => {
  it('allows everything when there are no rules', () => {
    expect(isAllowed(parseRobots(''), '/anything')).toBe(true);
  });

  it('honours a wildcard disallow', () => {
    const rules = parseRobots('User-agent: *\nDisallow: /private');

    expect(isAllowed(rules, '/private/thing')).toBe(false);
    expect(isAllowed(rules, '/public/thing')).toBe(true);
  });

  it('lets a longer allow override a disallow', () => {
    const rules = parseRobots('User-agent: *\nDisallow: /products\nAllow: /products/public');

    expect(isAllowed(rules, '/products/secret')).toBe(false);
    expect(isAllowed(rules, '/products/public/item')).toBe(true);
  });

  it('prefers a group naming us over the wildcard', () => {
    const rules = parseRobots(
      'User-agent: *\nDisallow: /\n\nUser-agent: BrassworthPriceWatch\nDisallow: /admin'
    );

    // The wildcard bans everything; the specific group does not.
    expect(isAllowed(rules, '/products/drill')).toBe(true);
    expect(isAllowed(rules, '/admin/panel')).toBe(false);
  });

  it('reads a crawl delay', () => {
    expect(parseRobots('User-agent: *\nCrawl-delay: 20').crawlDelaySeconds).toBe(20);
  });

  it('ignores comments and blank lines', () => {
    const rules = parseRobots('# a comment\n\nUser-agent: *\nDisallow: /x # trailing');
    expect(isAllowed(rules, '/x/y')).toBe(false);
  });

  it('detects a total ban', () => {
    expect(blocksEverything(parseRobots('User-agent: *\nDisallow: /'))).toBe(true);
    expect(blocksEverything(parseRobots('User-agent: *\nDisallow: /admin'))).toBe(false);
  });
});

describe('HostThrottle', () => {
  it('allows the first request immediately', () => {
    expect(new HostThrottle(10_000).msUntilAllowed('example.com', 1_000)).toBe(0);
  });

  it('makes a second request to the same host wait', () => {
    const throttle = new HostThrottle(10_000);
    throttle.record('example.com', 1_000);

    expect(throttle.msUntilAllowed('example.com', 3_000)).toBe(8_000);
    expect(throttle.msUntilAllowed('example.com', 11_000)).toBe(0);
  });

  it('keeps hosts independent', () => {
    const throttle = new HostThrottle(10_000);
    throttle.record('a.example', 1_000);

    expect(throttle.msUntilAllowed('b.example', 1_000)).toBe(0);
  });

  it('honours a longer crawl delay than our own minimum', () => {
    const throttle = new HostThrottle(10_000);
    throttle.record('example.com', 0);

    expect(throttle.msUntilAllowed('example.com', 5_000, 60)).toBe(55_000);
  });
});

describe('isPriceWatchEnabled', () => {
  it('is off unless explicitly enabled', () => {
    expect(isPriceWatchEnabled({})).toBe(false);
    expect(isPriceWatchEnabled({ PRICE_WATCH_ENABLED: 'false' })).toBe(false);
    expect(isPriceWatchEnabled({ PRICE_WATCH_ENABLED: '1' })).toBe(false);
    expect(isPriceWatchEnabled({ PRICE_WATCH_ENABLED: 'true' })).toBe(true);
  });
});

describe('PriceChecker', () => {
  function checkerWith(handler: (url: string) => Response, lookup: LookupFn = publicLookup) {
    return new PriceChecker({
      fetchImpl: (async (input: Parameters<typeof fetch>[0]) =>
        handler(typeof input === 'string' ? input : String(input))) as typeof fetch,
      throttle: new HostThrottle(0),
      now: () => 1_000_000,
      lookup,
    });
  }

  const ok = (body: string) => new Response(body, { status: 200 });

  it('refuses a non-https address', async () => {
    const checker = checkerWith(() => ok(''));
    const outcome = await checker.check('http://example.com/drill');

    expect(outcome).toMatchObject({ status: 'refused' });
  });

  it('refuses something that is not a URL', async () => {
    const checker = checkerWith(() => ok(''));
    expect((await checker.check('not a url')).status).toBe('refused');
  });

  it('obeys a robots.txt that disallows the path', async () => {
    const checker = checkerWith((url) =>
      url.endsWith('/robots.txt')
        ? ok('User-agent: *\nDisallow: /products')
        : ok(page({ '@type': 'Product', offers: { price: '10.00' } }))
    );

    expect((await checker.check('https://example.com/products/drill')).status).toBe(
      'blocked-by-robots'
    );
  });

  it('refuses when robots.txt cannot be read, rather than assuming permission', async () => {
    const checker = checkerWith((url) =>
      url.endsWith('/robots.txt') ? new Response('', { status: 500 }) : ok('')
    );

    expect((await checker.check('https://example.com/drill')).status).toBe('refused');
  });

  it('treats a missing robots.txt as no restrictions', async () => {
    const checker = checkerWith((url) =>
      url.endsWith('/robots.txt')
        ? new Response('', { status: 404 })
        : ok(page({ '@type': 'Product', offers: { price: '425.00' } }))
    );

    const outcome = await checker.check('https://example.com/drill');
    expect(outcome).toMatchObject({ status: 'ok', price: { amount: 425 } });
  });

  it('reports when a page has no structured price', async () => {
    const checker = checkerWith((url) =>
      url.endsWith('/robots.txt') ? new Response('', { status: 404 }) : ok('<html></html>')
    );

    expect((await checker.check('https://example.com/drill')).status).toBe('no-price');
  });

  it('reports a failing page rather than throwing', async () => {
    const checker = checkerWith((url) =>
      url.endsWith('/robots.txt')
        ? new Response('', { status: 404 })
        : new Response('', { status: 503 })
    );

    expect((await checker.check('https://example.com/drill')).status).toBe('error');
  });

  it('throttles a second request to the same host', async () => {
    const throttle = new HostThrottle(10_000);
    let clock = 1_000;

    const checker = new PriceChecker({
      fetchImpl: (async (input: Parameters<typeof fetch>[0]) => {
        const url = typeof input === 'string' ? input : String(input);
        return url.endsWith('/robots.txt')
          ? new Response('', { status: 404 })
          : ok(page({ '@type': 'Product', offers: { price: '10.00' } }));
      }) as typeof fetch,
      throttle,
      now: () => clock,
      lookup: publicLookup,
    });

    expect((await checker.check('https://example.com/a')).status).toBe('ok');

    clock = 2_000;
    const second = await checker.check('https://example.com/b');
    expect(second).toMatchObject({ status: 'throttled' });
  });

  describe('private network guard', () => {
    const product = page({ '@type': 'Product', offers: { price: '10.00' } });
    const fetched: string[] = [];
    const recording = (handler: (url: string) => Response) => (url: string) => {
      fetched.push(url);
      return handler(url);
    };

    it.each([
      'https://127.0.0.1/drill',
      'https://10.0.0.5/drill',
      'https://192.168.1.1/admin',
      'https://169.254.169.254/latest/meta-data/',
      'https://[::1]/drill',
      'https://[::ffff:127.0.0.1]/drill',
    ])('refuses %s without fetching anything', async (address) => {
      fetched.length = 0;
      const checker = checkerWith(recording(() => ok(product)));

      expect(await checker.check(address)).toMatchObject({ status: 'refused' });
      expect(fetched).toEqual([]);
    });

    it('refuses a name that resolves to a private address', async () => {
      fetched.length = 0;
      const checker = checkerWith(
        recording(() => ok(product)),
        async () => [{ address: '192.168.0.10', family: 4 }]
      );

      expect(await checker.check('https://router.example/drill')).toMatchObject({
        status: 'refused',
      });
      expect(fetched).toEqual([]);
    });

    it('refuses when any one of several addresses is private', async () => {
      const checker = checkerWith(
        () => ok(product),
        async () => [
          { address: '93.184.216.34', family: 4 },
          { address: '10.1.2.3', family: 4 },
        ]
      );

      expect((await checker.check('https://mixed.example/drill')).status).toBe('refused');
    });

    it('re-checks a redirect and will not follow it into the local network', async () => {
      fetched.length = 0;
      const checker = checkerWith(
        recording((url) => {
          if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
          if (url.startsWith('https://shop.example/'))
            return new Response('', {
              status: 302,
              headers: { location: 'https://169.254.169.254/latest/meta-data/' },
            });
          return ok(product);
        })
      );

      expect(await checker.check('https://shop.example/drill')).toMatchObject({
        status: 'refused',
      });
      expect(fetched.some((url) => url.includes('169.254'))).toBe(false);
    });

    it('still follows an ordinary redirect to a public page', async () => {
      const checker = checkerWith((url) => {
        if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
        if (url === 'https://shop.example/drill')
          return new Response('', { status: 301, headers: { location: '/products/drill' } });
        return ok(product);
      });

      expect(await checker.check('https://shop.example/drill')).toMatchObject({
        status: 'ok',
        price: { amount: 10 },
      });
    });

    it('gives up after too many redirects', async () => {
      let n = 0;
      const checker = checkerWith((url) =>
        url.endsWith('/robots.txt')
          ? new Response('', { status: 404 })
          : new Response('', { status: 302, headers: { location: `/hop${++n}` } })
      );

      expect((await checker.check('https://loop.example/start')).status).toBe('refused');
    });

    it('refuses an address carrying a username and password', async () => {
      const checker = checkerWith(() => ok(product));
      expect((await checker.check('https://user:pw@shop.example/drill')).status).toBe('refused');
    });
  });
});

describe('isPrivateAddress', () => {
  it.each([
    ['127.0.0.1', true],
    ['10.20.30.40', true],
    ['172.16.0.1', true],
    ['172.31.255.255', true],
    ['192.168.1.1', true],
    ['169.254.169.254', true],
    ['100.64.0.1', true],
    ['0.0.0.0', true],
    ['::1', true],
    ['fd00::1', true],
    ['fe80::1', true],
    ['::ffff:10.0.0.1', true],
    ['::ffff:7f00:1', true],
    ['not-an-ip', true],
    ['93.184.216.34', false],
    ['172.32.0.1', false],
    ['8.8.8.8', false],
    ['2606:4700:4700::1111', false],
  ])('%s -> %s', (address, expected) => {
    expect(isPrivateAddress(address)).toBe(expected);
  });
});

describe('readCapped', () => {
  it('stops reading at the cap', async () => {
    const big = new Response('x'.repeat(5000));
    expect((await readCapped(big, 1000)).length).toBe(1000);
  });

  it('returns the whole body when it fits', async () => {
    expect(await readCapped(new Response('hello'), 1000)).toBe('hello');
  });
});
