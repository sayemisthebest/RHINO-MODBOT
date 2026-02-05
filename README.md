# RHINO MOD (Discord Moderation Bot)

Discord.js v14 moderation bot with slash commands for tickets, reminders, purge tools, reaction reports, and member exports.

## Features

- Ticket system with one-click panel and typed ticket channels
- Moderation panel (`/modpanel`) with buttons for common actions
- Bulk message purge with optional user filter
- Reminder scheduler persisted in JSON
- Role add/remove in bulk from `.txt` files
- Reaction exports (`reacted` / `non-reacted`)
- Member exports to CSV

## Tech Stack

- Node.js
- discord.js `^14.25.1`
- dotenv

## Project Structure

```text
.
├─ commands/              # Slash command modules
├─ data/
│  ├─ reminders.json      # Reminder persistence
│  └─ tickets.json        # Ticket panel setup persistence
├─ utils/
│  └─ progress.js         # Progress text renderer
├─ index.js               # Bot runtime
├─ deploy-commands.js     # Slash command registration
├─ config.json            # Runtime config
└─ package.json
```

## Prerequisites

- Node.js 18+ (recommended 20+)
- A Discord application + bot token
- Bot invited to your server with required permissions

## Environment Variables

Create `.env` in the project root:

```env
DISCORD_TOKEN=your_bot_token_here
CLIENT_ID=your_application_id_optional
GUILD_ID=your_test_guild_id_optional
```

- `DISCORD_TOKEN`: required for both deploy + runtime
- `CLIENT_ID`: optional, auto-detected in deploy if missing
- `GUILD_ID`: optional
  - Set it for fast guild-scoped command updates
  - Omit it for global commands (can take up to ~1 hour to propagate)

## Config

`config.json`:

```json
{
  "reminderTickMs": 5000,
  "ticketChannelPrefix": "ticket",
  "ticketWelcomeMessage": "Please describe your issue here. A moderator will assist you soon."
}
```

## Install

```bash
npm install
```

## Register Slash Commands

```bash
npm run deploy
```

This reads every enabled file in `commands/` and registers it to Discord.

## Run Bot

```bash
npm start
```

## Required Discord Intents

Enabled in code:

- `Guilds`
- `GuildMembers`
- `GuildMessages`
- `GuildMessageReactions`
- `MessageContent`

Also enable the matching privileged intents in the Discord Developer Portal when required.

## Recommended Bot Permissions

- View Channels
- Send Messages
- Read Message History
- Manage Messages
- Manage Roles
- Manage Channels
- Attach Files

## Slash Commands

| Command | Purpose | Default Permission |
|---|---|---|
| `/help` | Show usage summary | None |
| `/modpanel` | Open button-based moderation panel | `ManageMessages` |
| `/setup` | Guided setup helper for tickets | `Administrator` |
| `/ticket-setup` | Deploy ticket panel button | `ManageChannels` |
| `/purge` | Delete up to 100 messages, optional user filter | `ManageMessages` |
| `/remind` | Add reminder (`10m`, `2h`, `1d`, `45s`) | `ManageMessages` |
| `/remind-list` | List pending reminders | `ManageMessages` |
| `/remind-remove` | Remove reminder by id | `ManageMessages` |
| `/roles-add-from-file` | Add role from `.txt` user list | `ManageRoles` |
| `/roles-remove-from-file` | Remove role from `.txt` user list | `ManageRoles` |
| `/reactions-reacted` | Export users who reacted | `ManageMessages` |
| `/reactions-nonreacted` | Export users who did not react | `ManageMessages` |
| `/reactions-extract` | Export reacted + optional non-reacted by role | `ManageMessages` |
| `/members-export` | Export all members to CSV (`name, username, avatar, roles`) | `ManageGuild` |
| `/members-after-post` | Export unique users who posted after a message | `ManageMessages` |

## File Input Format (`roles-*-from-file`)

One user per line in `.txt`:

- `userId`
- `username`
- `username#1234` (legacy discriminator format)

Ignored lines:

- Empty lines
- Lines starting with `#` (comments)

## Ticket System Notes

- Ticket setups are saved in `data/tickets.json`
- Ticket channels are created with the configured prefix (`ticketChannelPrefix`)
- Closing a ticket renames channel with `-closed` and deletes it shortly after

## Reminder System Notes

- Reminders are saved in `data/reminders.json`
- Background ticker checks due reminders every `reminderTickMs`
- Due reminder sends mention + note to target channel

## Troubleshooting

- Commands not visible:
  - Run `npm run deploy` again
  - Use `GUILD_ID` for instant guild updates while testing
- Bot says missing permissions:
  - Re-check channel/server permissions for the bot role
- Ticket actions fail:
  - Ensure bot can manage channels in target category
- Role import finds no users:
  - Confirm each line matches `userId`, `username`, or `username#1234`

## Security Notes

- Never commit `.env`
- Rotate token immediately if exposed
- `data/*.json` may contain server/user IDs; treat as sensitive operational data

## Scripts

- `npm run deploy` -> register slash commands
- `npm start` -> start bot runtime
