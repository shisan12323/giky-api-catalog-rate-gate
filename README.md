# Giky API Catalog Rate Gate

Fail a workflow when a selected row in a saved [Giky API](https://gikyapi.com/) public model catalog exceeds your accepted base price per image or per second. Use it when reviewing catalog revisions for a media automation before changing the rates your application expects.

Save the public catalog JSON to your repository and review changes to that file. It must be a JSON document of at most 10 MiB with `currency: "USD"`, a `models` array, and a `prices` array on the chosen model. Use the exact saved row values for the selection. This workflow input uses a fictional slug and rate.

```yaml
- uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
  with:
    persist-credentials: false
- uses: shisan12323/giky-api-catalog-rate-gate@v0.1.0
  id: catalog
  with:
    snapshot: test/catalog.json
    model: synthetic-video-model
    selection: '{"operation":"image-to-video","resolution":"720p","duration":5,"unit":"second","revision":1,"when":{"audio":false}}'
    ceiling-usd: '0.125001'
```

That synthetic selection produces `rate-usd=0.125001` and `unit=second`. Changing the ceiling to `0.125000` fails the step. For an unconditional row, omit `when`. Multiple exact matches, missing prices, and unsupported pricing data fail the step for review.

The action reads a local snapshot with the GitHub runner's Node.js 24 runtime. It uses no Giky API credentials, makes no network or generation calls, and does not read current billing data. Review catalog freshness, usage volume, fees for additional input images, and other charges separately when estimating a bill.

Run the offline checks with `node --test test/gate.test.cjs`.
