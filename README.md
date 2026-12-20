<p align="center">
  <img src="website/public/mark.svg" width="72" height="72" alt="OpenNames logo">
</p>

<h1 align="center">OpenNames</h1>

OpenNames lets AI apps like Claude check whether a website address or a package name is already taken.

Docs: <https://open-names.mintlify.site>

A website address such as `example.com` is called a **domain**. A **package** is a piece of code that other people can install. JavaScript packages are listed on [npm](https://www.npmjs.com/), and Python packages are listed on [PyPI](https://pypi.org/).

## What can it do?

- Check whether a domain is already registered.
- Show which company a domain was registered through, and when it expires.
- Check up to 25 domains at once.
- Check whether a package name is used on npm or PyPI.
- Check one name as a domain, on npm and on PyPI, all in one go.

For example, you can ask your AI:

> Is the name "prunely" free on npm, and is prunely.dev available?

## What is MCP?

MCP (Model Context Protocol) is a way for AI apps like Claude to use outside tools. A program that offers those tools is called an **MCP server**. OpenNames is an MCP server, so your AI app can ask it for live answers instead of guessing.

## Quick start

You do not need to install OpenNames. A public copy is already running on the internet, at this address:

```text
https://mcp.opennames-dev.workers.dev/mcp
```

You do not need an account or a password for it.

Pick your app: [Claude](#claude) · [Claude Code](#claude-code) · [Cursor](#cursor) · [Codex](#codex) · [ChatGPT](#chatgpt)

We tested the Claude Code steps, and the Codex setup commands. The Claude, Cursor and ChatGPT steps come from each app's own guide, and we have not tried them ourselves. Apps change their menus, so the names on your screen may differ a little.

### Claude

These steps are for the Claude website and desktop app. They follow [Claude's guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). A **connector** is Claude's name for a link to an outside tool.

1. Open your [connectors page](https://claude.ai/customize/connectors).

   You should see your connectors.

2. Click **Add**, then **Add custom connector**.

   You should see a box that asks for a web address.

3. Paste this address, then click **Continue**.

   ```text
   https://mcp.opennames-dev.workers.dev/mcp
   ```

   You should see a question about how to sign in.

4. Choose **No sign-in**, then click **Add**.

   You should see OpenNames in your list of connectors.

5. Start a chat. Click the **+** button at the lower left, then **Connectors**, and turn OpenNames on.

   You should see OpenNames switched on.

Claude's guide says free accounts can add one custom connector. On Team and Enterprise plans, an owner of the organization has to add it first.

### Claude Code

[Claude Code](https://code.claude.com/docs/en/setup) is a version of Claude that runs in a terminal. A **terminal** is a window where you type commands.

1. Add OpenNames.

   ```sh
   claude mcp add --transport http --scope user opennames https://mcp.opennames-dev.workers.dev/mcp
   ```

   You should see a line that starts with `Added HTTP MCP server opennames`.

2. Check the connection.

   ```sh
   claude mcp list
   ```

   You should see `opennames` followed by `Connected`.

3. Start Claude Code.

   ```sh
   claude
   ```

   You should see a place to type your question. Claude may ask permission before it uses OpenNames.

To remove OpenNames later, run this:

```sh
claude mcp remove --scope user opennames
```

### Cursor

[Cursor](https://cursor.com/download) is a code editor with a built-in AI. These steps follow [Cursor's guide](https://cursor.com/docs/context/mcp).

1. In your home folder, open the folder named `.cursor`. Open the file `mcp.json` inside it. Create the folder and the file if they do not exist.

   ```text
   ~/.cursor/mcp.json
   ```

   You should see the file open in your editor. The `~` means your home folder.

2. Paste this into the file, then save it. **JSON** is a text format for settings.

   ```json
   {
     "mcpServers": {
       "opennames": {
         "url": "https://mcp.opennames-dev.workers.dev/mcp"
       }
     }
   }
   ```

   You should see no error marks in the file. If the file already lists other servers, add only the `"opennames"` part inside `"mcpServers"`, with a comma between servers.

3. Restart Cursor, then open its **Customize** page.

   You should see `opennames` in the list of MCP servers.

### Codex

[Codex](https://developers.openai.com/codex/mcp) is OpenAI's coding assistant.

1. Add OpenNames.

   ```sh
   codex mcp add opennames --url https://mcp.opennames-dev.workers.dev/mcp
   ```

   You should see `Added global MCP server 'opennames'.`

2. Check the list.

   ```sh
   codex mcp list
   ```

   You should see `opennames` marked as `enabled`.

If you would rather edit the settings file yourself, open `~/.codex/config.toml` and paste this:

```toml
[mcp_servers.opennames]
url = "https://mcp.opennames-dev.workers.dev/mcp"
```

### ChatGPT

These steps follow [OpenAI's guide](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt). That guide lists custom MCP servers for Business, Enterprise and Edu plans, on the ChatGPT website. It does not say whether other plans have them.

1. Open the [Plugins page](https://chatgpt.com/plugins).

   You should see your plugins.

2. Click the plus button, then **Add custom MCP server**.

   You should see a form.

3. Type `opennames` as the name. Paste this address under **Connection**, and choose **No authentication**. **Authentication** means signing in.

   ```text
   https://mcp.opennames-dev.workers.dev/mcp
   ```

   You should see a warning about risks.

4. Read the warning, select **I understand and want to continue**, then select **Create as a plugin**.

   You should see the new plugin.

5. Install the plugin and start a new chat. Type `@` in the message box and pick the plugin.

   You should see the plugin's name in your message.

### Other apps

Any app that can connect to a remote MCP server over **Streamable HTTP** should be able to use the address above. Streamable HTTP is the way MCP messages travel over the internet. If it does not work, see the common problems in the [install guide](docs/install.mdx).

## Example

This is a real question and answer. We asked Claude Code on 20 December 2026, with OpenNames connected.

**Question**

> Is the name "prunely" free on npm, and is prunely.dev available? Answer in two or three short sentences, without markdown.

**Answer**

> No registration record found for "prunely" on npm or for prunely.dev, though neither result confirms that you can publish the package or register the domain; a registrar and an actual npm publish would settle that. Checked 2026-12-20 at 17:33 UTC via https://registry.npmjs.org/prunely and https://pubapi.registry.google/rdap/domain/prunely.dev (RDAP).

A **registry** is the official list where names are recorded. A **registrar** is a company that sells domains. **RDAP** is the standard way to ask a domain registry about a name. Your answer may be worded differently, and the results can change over time.

## Tools

A **tool** is one job that your AI app can ask OpenNames to do. Your AI picks the right one for your question, so you do not type these yourself.

| Tool | What it does | Example input |
| --- | --- | --- |
| `domain_lookup` | Looks up one domain | `{"domain":"example.com"}` |
| `domain_bulk` | Looks up to 25 domains, or one name with up to 25 endings | `{"name":"example","tlds":["com","co.uk"]}` |
| `npm_lookup` | Looks up a package on npm | `{"name":"react"}` |
| `pypi_lookup` | Looks up a package on PyPI | `{"name":"requests"}` |
| `name_check` | Checks one name as a domain, on npm and on PyPI | `{"name":"quillstack"}` |
| `supported_tlds` | Lists the domain endings it can check | `{}` |

A domain ending, such as `com` or `co.uk`, is called a **TLD** (top-level domain). `name_check` tries `com`, `net` and `org` unless you ask for others.

### What the results mean

| The tool returns | In plain words |
| --- | --- |
| `registered` (domains) or `exists` (npm, PyPI) | **Taken** |
| `not_found` for a domain | **Not registered** |
| `not_found` for npm or PyPI | **No package found** |

With `not_found`, the tool also says `No registration record found`. It does not confirm that you can register the domain or publish the package.

More detail is in the [tool reference](docs/tools.mdx).

## Run it locally

Follow this section if you want to change the code. "Locally" means on your own computer.

You need two programs first:

- [Git](https://git-scm.com/downloads), which downloads code and keeps track of changes.
- [Node.js](https://nodejs.org/en/download) version 22 or newer, which runs the code. It comes with **npm**, a tool that downloads the other code a project needs.

### Start the server

1. Check your Node.js version.

   ```sh
   node -v
   ```

   You should see `v22` or a higher number.

2. Download the code.

   ```sh
   git clone https://github.com/AnalShaju/opennames.git
   ```

   You should see `Cloning into 'opennames'...`

3. Go into the new folder.

   ```sh
   cd opennames
   ```

   You should see `opennames` in the line where you type.

4. Install what the project needs.

   ```sh
   npm ci
   ```

   You should see a line that starts with `added`, followed by a number of packages.

5. Start the server.

   ```sh
   npx wrangler dev
   ```

   You should see `Ready on http://127.0.0.1:8787`. That address is your own computer. Leave this window open.

6. Open this address in your web browser.

   ```text
   http://localhost:8787/health
   ```

   You should see `{"status":"ok","service":"opennames"}`.

Your own server's MCP address is `http://localhost:8787/mcp`. `localhost` means your own computer. Apps that run on your computer, such as Claude Code, can use it. The Claude and ChatGPT websites cannot reach it.

To stop the server, press `Ctrl+C` in its window.

The server uses **Cloudflare Workers**, a service that runs small programs on the internet. You do not need a Cloudflare account to run it on your computer.

### Start the website

The website is a separate project in the [`website`](website/README.md) folder. Run these from the `opennames` folder.

1. Install what the website needs.

   ```sh
   npm ci --prefix website
   ```

   You should see a line that starts with `added`.

2. Start the website.

   ```sh
   npm run dev
   ```

   You should see a `Local:` address, such as `http://localhost:3000`. Open it in your browser.

### Put your own copy online

To put your server on Cloudflare, follow the [self-hosting guide](docs/self-hosting.mdx).

<details>
<summary>Advanced: run the Node.js version on your own machine</summary>

There is also a version that runs on plain Node.js. It needs an **HTTPS reverse proxy** in front of it. That is a second program that handles the secure connection and passes requests on.

1. Build the server.

   ```sh
   npm run build
   ```

   You should see `Build success`.

2. Tell it its public address, and start it. In macOS or Linux, run this:

   ```sh
   MCP_URL=https://mcp.example.com/mcp npm start
   ```

   You should see `OpenNames listening for https://mcp.example.com/mcp`.

   In Windows PowerShell, run these two commands:

   ```powershell
   $env:MCP_URL = "https://mcp.example.com/mcp"
   npm start
   ```

   You should see the same line.

Replace `mcp.example.com` with your own domain. The proxy must pass on the original `Host` header, which is the domain name the visitor asked for. The server rejects requests for any other name, so opening `localhost` directly does not work.

These settings are called **environment variables**: named values you set in the terminal before you start a program.

| Variable | Needed? | Default | What it sets |
| --- | --- | --- | --- |
| `MCP_URL` | Yes | None | Your public `https` address, ending in `/mcp` |
| `HOST` | No | `127.0.0.1` | The IP address to listen on |
| `PORT` | No | `3000` | The port number to listen on |
| `TRUSTED_PROXY_IP` | No | Not set | Your proxy's IP address. When set, only the proxy is allowed, and it must send `X-Real-IP` |
| `WHOIS_IE` | No | `false` | `true` turns on checks for `.ie` domains |

</details>

## FAQ

### Is it free?

Yes. The code is free to use under the MIT license. The public server does not ask for payment or an account. It does limit how fast you can ask: about 60 requests a minute for each person.

### Does it need an API key?

No. An **API key** is a secret password that some services give to programs. OpenNames does not use one.

### Does it show prices?

No. It does not show what a domain costs.

### If nothing is found, is the name mine to take?

Not for certain. "Not registered" and "No package found" mean the registry has no record: the tool says "No registration record found". The name could still be reserved, blocked or sold at a special price. Check with a registrar, npm or PyPI before you rely on it.

### Is my data stored?

- OpenNames sends the names you check to the public registries. That is how it looks them up.
- It has no user accounts and no database.
- It keeps some results for a short time, at most 15 minutes, so repeat questions are faster.
- Its own error messages do not record the names you check.
- The public server runs on Cloudflare with logging turned on, so Cloudflare may record basic details about each request.

Your AI app has its own privacy rules. Do not check a name you need to keep secret.

## Help and project rules

- [How to contribute](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [MIT license](LICENSE)
- [Report a problem](https://github.com/AnalShaju/opennames/issues)
