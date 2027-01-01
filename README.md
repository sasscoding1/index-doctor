# Index doctor

A site has been live for weeks and a page is still not on Google. Often one forgotten line is the reason: a `noindex` from the building phase, a `robots.txt` rule that blocks too much, or a canonical link that points to the staging site. This script finds that line.

**Try it, or paste your own code:** https://codepen.io/shoron-wordpress-shopify-developer/pen/WbONNYd

## Use it on your page

1. Open the page in Chrome or Edge, best in a private window so you are not logged in. Press `F12`.
2. Copy [`index-doctor.js`](index-doctor.js), paste it into the **Console** and press Enter.
3. Run:

```js
await indexDoctor.check()
```

It loads the same page and `/robots.txt` of that site once more, to read the status and the hidden headers. It sends nothing anywhere else.

## What it finds

| Level | Problem |
|---|---|
| stop | `noindex` or `none` in a robots or googlebot tag |
| stop | `noindex` in the `X-Robots-Tag` header, which you can't see in the page |
| stop | A `robots.txt` rule that blocks the page, with the exact line |
| stop | A canonical link to another domain, such as the staging site |
| stop | The page answers with an error status |
| check | A canonical link to another page, more than one, an empty one, or one outside `<head>` |
| check | `noindex` and a `robots.txt` block together: Google can't open the page, so it never sees the `noindex` |
| weak | No title or no description |

## Where to change it

- **WordPress:** Settings > Reading > "Discourage search engines", then the settings of the page in your SEO plugin.
- **Shopify:** Online Store > Preferences (password page and search listing), then `theme.liquid` and `robots.txt.liquid`.
- **Header:** the server, the hosting panel, a security plugin or a CDN.

## Testing a robots.txt rule

```js
indexDoctor.rule("User-agent: *\nDisallow: /p", "https://shop.example/products/boots")
// → the rule "Disallow: /p". null means that no rule applies
```

It follows Google's published rules: the group for Googlebot comes before `*`, `*` and `$` are wildcards, the longest path wins, and with equal length `Allow` wins.

## Limits

- It checks one page, for Google. Other search engines may read `robots.txt` a little differently.
- It can't tell whether Google already has the page, or whether the content is good enough. Use the URL inspection in Google Search Console for that.
- No problem found does not promise a place in the results. New pages can take days or weeks.
- This is not a Google product.

## Tests

[`test.html`](test.html) has 36 checks: 16 for `robots.txt`, several of them from the examples in Google's documentation, and 20 for pages and headers. Open the file in a browser.

See also: [product-schema-doctor](https://github.com/sasscoding1/product-schema-doctor), for prices that don't show up in the results.

Made by [Sheikh Abu Sufian Shoron](https://github.com/sasscoding1), WordPress and Shopify developer at [Thecodude](https://thecodude.com/). Built with help from an AI coding assistant.
