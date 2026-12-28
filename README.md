# Project Pricing Desk

A Persian, right-to-left tool for estimating digital project costs in Iranian tomans and preparing client quotes.

## Getting started

Open [index.html](index.html) in your browser. The form runs without a server or installed dependencies. Select **Load sample** (بارگذاری نمونه) to try an online store project.

1. Enter a project name and description, then select one or more services.
2. Review the suggested hours for website design, automation, and chatbots. Enter hours manually for AI agents and custom products.
3. Confirm the hours for each service and the hourly rate. Enter any one-time fees, monthly cost status, budget ceiling, and deposit percentage as applicable.
4. Review the estimate and select **Copy client quote**. **Copy ChatGPT prompt** is also available for incomplete estimates.

The sample rate is 800,000 tomans per hour. The browser saves only the confirmed hourly rate for future visits. Reference prices include the package scope and a link to the source for comparison.

## Checking reference prices

Use Node.js to run a manual check. The result is saved to `reference-status.js` and appears the next time you open the page.

```powershell
node scripts/refresh-references.mjs --force
```

To register an automatic check in Windows Task Scheduler, run this command from the project root.

```powershell
.\scripts\install-reference-task.ps1
```

The task runs at 9 a.m. while you are signed in to Windows, even if the browser is closed. It checks all sources every 28 days. If a source fails, the last verified price is kept and the task retries the next day.

## Tests

The acceptance tests exercise the estimate form and price-check notices in Chromium. They require Node.js and Chrome or Chromium. If the browser is installed in a different location, set the `PRICING_BROWSER` environment variable to its executable path.

```powershell
node --test
```

## Project documentation

- [Specification and acceptance criteria](.scratch/project-pricing/spec.md)
- [Research on digital project pricing in Iran](docs/research/project-pricing-iran.md)
- [Client discovery questionnaire](to-questionnaire-client-discovery.md)
- [Glossary](GLOSSARY.md)
