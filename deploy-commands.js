require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { REST, Routes } = require("discord.js");

const commands = [];
const commandsPath = path.join(__dirname, "commands");

for (const file of fs.readdirSync(commandsPath).filter((f) => f.endsWith(".js"))) {
  const command = require(path.join(commandsPath, file));
  if (!command || command.disabled) continue;
  if (!command.data || !command.execute) continue;
  commands.push(command.data.toJSON());
}

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    if (!process.env.DISCORD_TOKEN) {
      throw new Error("Missing DISCORD_TOKEN in .env");
    }

    const app = await rest.get(Routes.oauth2CurrentApplication());
    const clientId = process.env.CLIENT_ID || app.id;
    const guildId = process.env.GUILD_ID;

    if (guildId) {
      console.log(`Registering guild slash commands for guild ${guildId}...`);
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
      console.log("Commands registered (guild scope).");
      return;
    }

    console.log("GUILD_ID not set. Registering global slash commands...");
    await rest.put(Routes.applicationCommands(clientId), { body: commands });
    console.log("Commands registered (global scope). Global propagation can take up to 1 hour.");
  } catch (error) {
    console.error(error);
  }
})();
