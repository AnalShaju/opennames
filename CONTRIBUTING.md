# Contributing to OpenNames

Welcome, and thank you for being here. Beginners and first-time contributors are welcome. You do not need to be an expert to help. Fixing one spelling mistake is a real contribution.

**Contributing** means helping to improve the project. OpenNames lets AI apps check whether a domain or a package name is taken. The [README](README.md) explains what that means.

Using an AI coding agent? It will read [AGENTS.md](AGENTS.md) for project rules.

## Ways to help

- **Report a bug.** A bug is something that does not work the way it should. See [How to report a bug](#how-to-report-a-bug).
- **Suggest an idea.** Open an [issue](https://github.com/AnalShaju/opennames/issues) and describe what you would like. An **issue** is a note on GitHub about a problem or an idea.
- **Fix the docs.** Docs are the written guides, such as this one. If something confused you, that is worth fixing.
- **Write code.** For a big change, open an issue first, so that nobody does the same work twice.

## Your first contribution, step by step

You need three things:

- A free account on [GitHub](https://github.com/), the website where this project lives.
- [Git](https://git-scm.com/downloads), a program that keeps track of changes to files.
- [Node.js](https://nodejs.org/en/download) version 22 or newer. It comes with **npm**, a tool that downloads the other code a project needs.

You type the commands below into a **terminal**, which is a window for typing commands.

### 1. Fork the project

A **fork** is your own copy of the project on GitHub.

1. Open the [OpenNames page on GitHub](https://github.com/AnalShaju/opennames).
2. Click **Fork**, then **Create fork**.

You should see the project at `github.com/<your-username>/opennames`.

### 2. Clone your fork

To **clone** is to download a copy to your computer.

1. Run this command. Replace `<your-username>` with your GitHub username.

   ```sh
   git clone https://github.com/<your-username>/opennames.git
   ```

   You should see `Cloning into 'opennames'...`

2. Go into the new folder.

   ```sh
   cd opennames
   ```

   You should see `opennames` in the line where you type.

3. Save a link to the original project, under the name `upstream`. You use it later to get other people's changes.

   ```sh
   git remote add upstream https://github.com/AnalShaju/opennames.git
   ```

   You should see no message. That means it worked.

### 3. Install

1. Install what the project needs.

   ```sh
   npm ci
   ```

   You should see a line that starts with `added`.

2. If you plan to change the website, install its needs too. The website is a separate project.

   ```sh
   npm ci --prefix website
   ```

   You should see a line that starts with `added`.

### 4. Create a branch

A **branch** is a separate line of work, so your change stays apart from the main copy.

1. Make a new branch and switch to it.

   ```sh
   git switch -c my-change
   ```

   You should see `Switched to a new branch 'my-change'`.

### 5. Make your change

1. Open the files in any text editor, make your change and save it.

   You should see your new text in the file.

2. Ask Git what changed.

   ```sh
   git status
   ```

   You should see the names of the files you edited.

### 6. Run the checks

**Checks** are commands that look for mistakes. Run all five.

1. Look for common mistakes in the code. This is called **linting**.

   ```sh
   npm run lint
   ```

   You should see no errors.

2. Check the types. A **type check** finds places where the code mixes up kinds of data, such as text and numbers.

   ```sh
   npm run typecheck
   ```

   You should see no errors.

3. Run the tests. A **test** is code that checks other code does what it should.

   ```sh
   npm test
   ```

   You should see that all tests passed.

4. Build the Node.js server. To **build** is to turn the code into files that can run.

   ```sh
   npm run build
   ```

   You should see `Build success`.

5. Practise the Cloudflare build. **Cloudflare** is the service that hosts the public server. This command puts nothing online.

   ```sh
   npm run build:worker
   ```

   You should see `--dry-run: exiting now.`

If you changed the website, run these three too. The website test needs the [Google Chrome](https://www.google.com/chrome/) browser.

1. Check the website's types.

   ```sh
   npm run typecheck:website
   ```

   You should see no errors.

2. Test the website in a browser.

   ```sh
   npm run test:website
   ```

   You should see `fail 0` near the end. This can take a few minutes.

3. Build the website.

   ```sh
   npm run build:website
   ```

   You should see no errors, and a new folder at `website/out`.

If you changed how lookups or tools work, also run this test. It asks the real registries, so it needs the internet. A **registry** is the official list where names are recorded.

1. Run the server test.

   ```sh
   npm run test:worker
   ```

   You should see `fail 0`.

### 7. Commit your change

A **commit** is a saved snapshot of your change, with a short message about it.

1. The first time you use Git, tell it your name. Use your own name between the quotes.

   ```sh
   git config --global user.name "Your Name"
   ```

   You should see no message.

2. Tell it your email. Others can see this email. GitHub can give you a private one in your account's email settings.

   ```sh
   git config --global user.email "you@example.com"
   ```

   You should see no message.

3. Choose the files to include. Replace `README.md` with the files you changed.

   ```sh
   git add README.md
   ```

   You should see no message.

4. Save the commit. Write your own short message between the quotes.

   ```sh
   git commit -m "Fix a typo in the README"
   ```

   You should see a line such as `1 file changed`.

### 8. Push your branch

To **push** is to send your commits from your computer to your fork.

1. Push the branch.

   ```sh
   git push -u origin my-change
   ```

   You should see `set up to track 'origin/my-change'`. GitHub may ask you to sign in first.

### 9. Open a pull request

A **pull request** asks the project's owner to add your change to the project.

1. Open your fork on GitHub.

   You should see your fork's page.

2. Click **Compare & pull request**. If you do not see it, open the **Pull requests** tab and click **New pull request**.

   You should see a form.

3. Write a clear title. Say what you changed, why, and which checks you ran.

   You should see your text in the form.

4. Click **Create pull request**.

   You should see your pull request on the OpenNames page.

Someone may ask for changes. That is normal. Make the change, commit it and push again, and the pull request updates by itself.

### Before your next change

Get the newest version of the project first.

1. Go back to the main branch.

   ```sh
   git switch main
   ```

   You should see `Switched to branch 'main'`.

2. Download the newest changes.

   ```sh
   git pull upstream main
   ```

   You should see `Already up to date.` or a list of updated files.

## Project structure

| Folder or file | What is in it |
| --- | --- |
| `src/core/` | The lookups, the name checks and the short-term memory of results |
| `src/core/providers/` | The code that talks to each registry |
| `src/mcp/` | The six tools, and the Node.js server |
| `src/runtime/` | Extra code for WHOIS, an older way to look up some domains |
| `src/worker.ts` | Where the Cloudflare server starts |
| `tests/` | The tests |
| `website/` | The website, with its own [guide](website/README.md) |
| `docs/` | The documentation site, with the [tools page](docs/tools.mdx), and notes on [how it is built](docs/architecture.md) |
| `package.json` | The list of commands and needed code |
| `wrangler.jsonc` | Settings for Cloudflare |

## Writing docs

The documentation pages are in the `docs/` folder. They are built with [Mintlify](https://mintlify.com/docs), a tool that turns text files into a website. To add a page, create an `.mdx` file in `docs/` and add its name to `docs/docs.json`.

To see your changes before you share them, you need Node.js 22.20 or newer. Version 25 does not work.

1. Install the Mintlify command line tool.

   ```sh
   npm i -g mint
   ```

   You should see a line that starts with `added`.

2. Go to the docs folder.

   ```sh
   cd docs
   ```

   You should see `docs` at the end of your terminal prompt.

3. Start the preview.

   ```sh
   mint dev
   ```

   You should see `preview ready` and a `localhost` address. Open it in your browser.

4. Press `Ctrl+C` to stop, then check the links.

   ```sh
   mint broken-links
   ```

   You should see `success no broken links found`.

## Before you open a pull request

- [ ] The checks pass.
- [ ] The pull request does one thing only.
- [ ] The title says clearly what changed.
- [ ] Your code looks like the code around it.
- [ ] If you changed how the code behaves, you added or updated a test. Tests use made-up registry answers, not real ones.
- [ ] If you changed what people see or type, you updated the docs.
- [ ] Nothing secret is included, such as passwords or private keys.
- [ ] Nothing says a name is "available" for certain. A missing record does not prove that.

To run one test file while you work, add its name to the command:

```sh
npm test -- tests/domain.test.ts
```

You should see that the tests in that file passed.

## How to report a bug

1. Search the [issues](https://github.com/AnalShaju/opennames/issues) to see if someone has reported it.
2. If not, click **New issue**.
3. Include what you did, what you expected, and what happened instead. Copy the exact error message.
4. Add your setup: your AI app or browser, and your computer's system.

Here is a made-up example:

> **Title:** The copy button does nothing in my browser
>
> **What I did:** I opened the website and clicked "Copy" next to the server address.
>
> **What I expected:** The address is copied.
>
> **What happened:** Nothing was copied. No message appeared.
>
> **My setup:** Firefox on Windows 11.

Do not put passwords or private names in an issue. Everyone can read it.

## Need help?

Open an [issue](https://github.com/AnalShaju/opennames/issues) and ask. Questions from beginners are welcome.

## Rules and license

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). The project is shared under the [MIT license](LICENSE).
