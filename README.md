# Kira · Solana receipts in Malaysian ringgit

[Open Kira](https://kira-ringgit.sagesesame32.chatgpt.site) · [Price data by CoinGecko](https://www.coingecko.com/en/api/)

A Malaysian freelancer who bills in ringgit and receives SOL or USDC can check the value at payment time, compare an invoice and save the evidence without connecting a wallet.

## Try a receipt

Choose **Look up payment**, select the example signature and press **Find transfers**. Open **Compare with an invoice** and enter 250. The recorded payment of 57.739866 USDC was worth approximately RM240.86 at the preceding quote, RM9.14 below the hypothetical invoice. The sender and recipient are unrelated public accounts. No invoice is attributed to them.

Print a PDF or check the signature in Solana Explorer. Export CSV includes every filtered row across pages. The calculator uses the last available quote on a selected Malaysian day. A transaction lookup uses its actual block time.

![Payments and historical MYR values](docs/payments.png)
![Comparing an example receipt with an invoice](docs/found.png)
![Date calculator](docs/calculator.png)
<img src="docs/phone390.png" width="320" alt="Mobile payments">

## Local setup

Use Node.js 22.18 or newer. No dependency installation or wallet is needed.

```sh
git clone https://github.com/chaiyifeng3-bit/kira-ringgit.git
cd kira-ringgit
npm test
npm start
```

Open http://localhost:3000. Public providers have rate limits. Optionally copy .env.example to .env and set a CoinGecko Demo or Pro key or an alternate Solana RPC URL. Run `node --env-file=.env server.mjs`. Keep keys on the server. Run `npm run build` for the standalone Worker in dist/server/index.js.

## How CoinGecko API is used

The server requests 30 days of MYR prices from /coins/{id}/market_chart for solana and usd-coin, then adds newer /simple/price quotes when available. Chart and spot caches last 15 and 2 minutes respectively. USDC gets its own MYR series. Each receipt uses a quote at or before settlement within two hours, rounded to sen after multiplication. Missing matches are excluded from totals. Latest value assumes the original amount is unchanged. Quotes are indicative and exclude fees.

Saved quotes and ten public examples from December 2026 keep the demo usable during outages. Check quote timestamps. Individual example signatures can fall back to saved transfers. Other lookups require live RPC access.

## How Solana is used

Kira reads finalized mainnet transactions via getTransaction. Wallet mode combines getTokenAccountsByOwner and getSignaturesForAddress, scanning up to 16 signatures per address across the wallet and up to three USDC accounts. It inspects up to 12 distinct recent transactions in 30 days. Partial scans are flagged.

Only explicit top-level SOL and canonical SPL USDC transfers count. Kira checks mint, token account owners and decimals, skips failed or self transfers and ignores inner instructions. Wallet mode only includes incoming payments. A signature can show multiple direct transfers. This limited scan cannot establish complete income or tax liability.

Public identifiers go to the server and RPC provider. Invoice inputs stay in the browser. Never enter private keys. Kira cannot sign or move funds.

Built during Long Tail 2026 with AI assistance. Inter and Lucide license notices are in web/.

If the server request fails, the browser can query CoinGecko and PublicNode directly with public, keyless requests. These providers then see the browser IP address.
