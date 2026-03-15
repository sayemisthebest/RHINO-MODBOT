require("dotenv").config();
const fs = require("fs");
const path = require("path");
const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  Events,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  ChannelType,
  PermissionsBitField,
  EmbedBuilder,
  MessageFlags,
} = require("discord.js");
const { renderProgress } = require("./utils/progress");
const { buildMainPanel } = require("./commands/modpanel");

const config = require("./config.json");

const DATA_DIR = path.join(__dirname, "data");
const REMINDERS_PATH = path.join(DATA_DIR, "reminders.json");
const TICKETS_PATH = path.join(DATA_DIR, "tickets.json");

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(REMINDERS_PATH)) fs.writeFileSync(REMINDERS_PATH, JSON.stringify({ reminders: [] }, null, 2));
  if (!fs.existsSync(TICKETS_PATH)) fs.writeFileSync(TICKETS_PATH, JSON.stringify({ setups: {} }, null, 2));
}

function readJson(p) {
  const raw = fs.readFileSync(p, "utf8").trim();
  if (!raw) {
    if (p === REMINDERS_PATH) return { reminders: [] };
    if (p === TICKETS_PATH) return { setups: {} };
    return {};
  }
  try {
    return JSON.parse(raw);
  } catch {
    if (p === REMINDERS_PATH) return { reminders: [] };
    if (p === TICKETS_PATH) return { setups: {} };
    return {};
  }
}
function writeJson(p, obj) {
  fs.writeFileSync(p, JSON.stringify(obj, null, 2));
}

ensureDataFiles();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,          // needed for roles + role members
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions, // needed for reaction extraction
    GatewayIntentBits.MessageContent,        // needed to receive message events + attachments
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

client.commands = new Collection();

// Load commands
const commandsPath = path.join(__dirname, "commands");
for (const file of fs.readdirSync(commandsPath).filter((f) => f.endsWith(".js"))) {
  const command = require(path.join(commandsPath, file));
  if (!command || command.disabled) continue;
  if (!command.data || !command.execute) continue;
  client.commands.set(command.data.name, command);
}

// ---- Reminders ticker ----
async function processReminders() {
  const db = readJson(REMINDERS_PATH);
  const now = Date.now();

  const due = db.reminders.filter((r) => r.dueAt <= now && !r.sent);
  if (due.length === 0) return;

  for (const r of due) {
    try {
      const guild = await client.guilds.fetch(r.guildId).catch(() => null);
      if (!guild) continue;

      const channel = await guild.channels.fetch(r.channelId).catch(() => null);
      if (!channel || !channel.isTextBased()) continue;

      const content = `<@${r.userId}> ⏰ **Reminder:** ${r.note}`;
      await channel.send({ content });

      r.sent = true;
      r.sentAt = now;
    } catch (e) {
      // ignore
    }
  }

  writeJson(REMINDERS_PATH, db);
}

// ---- Ticket helpers ----
async function createTicketChannel({ guild, opener, setup, typeId }) {
  const ticketType = getTicketType(typeId);
  const prefix = config.ticketChannelPrefix || "ticket";
  const safeName = opener.user.username.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 20);
  const channelName = `${prefix}-${ticketType.prefix}-${safeName}`;

  const categoryId = setup.categoryId || null;

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
    { id: opener.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] },
    // staff role(s)
    ...setup.staffRoleIds.map((rid) => ({
      id: rid,
      allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.ManageMessages],
    })),
    { id: guild.members.me.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.ManageChannels] },
  ];

  const ch = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: categoryId || undefined,
    permissionOverwrites: overwrites,
    reason: `Ticket opened by ${opener.user.username}`,
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_close")
      .setLabel("Close Ticket")
      .setStyle(ButtonStyle.Danger)
  );

  const embed = new EmbedBuilder()
    .setTitle("Ticket Created")
    .setDescription(ticketType.welcome || config.ticketWelcomeMessage || "Describe your issue here.")
    .addFields({ name: "Opened by", value: `<@${opener.id}>`, inline: true });

  await ch.send({ content: `<@${opener.id}>`, embeds: [embed], components: [row] });
  return ch;
}

const TICKET_TYPES = [
  { id: "support", label: "Support", prefix: "support", welcome: "Please describe your issue." },
  {
    id: "payment",
    label: "Payment",
    prefix: "payment",
    welcome:
      "If you already paid but did not receive roles, go to website dashboard and copy the transaction like this:\nExample:\nVIP package for 11/2025\nrs_vip_october_2025_68d0c7114df0349efe49598c_lasu6lmhaqlfgf",
  },
  { id: "profile", label: "Profile", prefix: "profile", welcome: "Please explain the problem." },
  { id: "discord", label: "Discord", prefix: "discord", welcome: "Please share details." },
];

function getTicketType(typeId) {
  return TICKET_TYPES.find((t) => t.id === typeId) || TICKET_TYPES[0];
}

function parseIdFromMention(input, type) {
  if (!input) return null;
  const s = String(input).trim();
  let m = null;
  if (type === "user") m = s.match(/^<@!?(\d+)>$/);
  if (type === "role") m = s.match(/^<@&(\d+)>$/);
  if (type === "channel") m = s.match(/^<#(\d+)>$/);
  if (m) return m[1];
  if (/^\d{16,20}$/.test(s)) return s;
  return null;
}

function parseDurationToMs(s) {
  const m = String(s).trim().match(/^(\d+)\s*([smhd])$/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const unit = m[2].toLowerCase();
  const mult = unit === "s" ? 1000 : unit === "m" ? 60000 : unit === "h" ? 3600000 : 86400000;
  return n * mult;
}

function parseMessageLink(url) {
  const m = String(url || "").match(/discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)/);
  if (!m) return null;
  return { guildId: m[1], channelId: m[2], messageId: m[3] };
}

function formatUserLine(user) {
  return user.username;
}

async function resolveUserId(guild, input) {
  const direct = parseIdFromMention(input, "user");
  if (direct) return direct;

  const needle = String(input || "").trim().replace(/^@/, "").toLowerCase();
  if (!needle) return null;

  await guild.members.fetch().catch(() => null);

  const member = guild.members.cache.find((m) => {
    const username = (m.user.username || "").toLowerCase();
    const globalName = (m.user.globalName || "").toLowerCase();
    const display = (m.displayName || "").toLowerCase();
    return needle === username || needle === globalName || needle === display;
  });

  return member ? member.id : null;
}

const pendingRoleOps = new Map();
const pendingDMOps = new Map();

function normalizeTagLike(line) {
  return line.toLowerCase();
}

function parseLines(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
}

async function applyRoleFromText({ guild, role, mode, text }) {
  const lines = parseLines(text);
  await guild.members.fetch().catch(() => null);

  let count = 0;
  const notFound = [];
  const failed = [];

  for (const line of lines) {
    try {
      let member = null;
      if (/^\d{16,20}$/.test(line)) {
        member = await guild.members.fetch(line).catch(() => null);
      } else {
        const needle = normalizeTagLike(line);
        member =
          guild.members.cache.find((m) => {
            const u = m.user;
            const discrim = u.discriminator && u.discriminator !== "0" ? `#${u.discriminator}` : "";
            const tagLike = normalizeTagLike(`${u.username}${discrim}`);
            const usernameLike = normalizeTagLike(u.username);
            return needle === tagLike || needle === usernameLike;
          }) || null;
      }

      if (!member) {
        notFound.push(line);
        continue;
      }

      if (mode === "add") {
        if (!member.roles.cache.has(role.id)) {
          await member.roles.add(role);
          count++;
        }
      } else {
        if (member.roles.cache.has(role.id)) {
          await member.roles.remove(role);
          count++;
        }
      }
    } catch (e) {
      failed.push(line);
    }
  }

  return { count, notFound, failed };
}

async function sendBulkDMs({ guild, client, messageContent, text, files = [] }) {
  const lines = parseLines(text);
  await guild.members.fetch().catch(() => null);

  let sent = 0;
  let failed = [];
  let notFound = [];

  for (const line of lines) {
    try {
      let user = null;

      // Try to resolve by user ID
      if (/^\d{16,20}$/.test(line)) {
        user = await client.users.fetch(line).catch(() => null);
      } else {
        // Try to find in guild members by username
        const needle = normalizeTagLike(line);
        const member = guild.members.cache.find((m) => {
          const u = m.user;
          const discrim = u.discriminator && u.discriminator !== "0" ? `#${u.discriminator}` : "";
          const tagLike = normalizeTagLike(`${u.username}${discrim}`);
          const usernameLike = normalizeTagLike(u.username);
          return needle === tagLike || needle === usernameLike;
        });
        user = member ? member.user : null;
      }

      if (!user) {
        notFound.push(line);
        continue;
      }

      try {
        const dmOptions = { content: messageContent };
        if (files.length > 0) {
          dmOptions.files = files;
        }
        await user.send(dmOptions);
        sent++;
      } catch (dmErr) {
        // User has DMs disabled or doesn't accept DMs
        failed.push(line);
      }
    } catch (e) {
      failed.push(line);
    }
  }

  return { sent, notFound, failed };
}

client.on(Events.MessageCreate, async (message) => {
  if (!message.guild || message.author.bot) return;

  const key = `${message.guild.id}:${message.author.id}`;
  
  // Check for pending role operations
  const pendingRole = pendingRoleOps.get(key);
  if (pendingRole) {
    if (pendingRole.channelId !== message.channel.id) return;
    if (pendingRole.expiresAt <= Date.now()) {
      pendingRoleOps.delete(key);
      return;
    }

    const attachment = message.attachments.find((a) => a.name && a.name.toLowerCase().endsWith(".txt"));
    if (!attachment) return;

    pendingRoleOps.delete(key);

    const role = await message.guild.roles.fetch(pendingRole.roleId).catch(() => null);
    if (!role) {
      await message.reply("? Role not found.").catch(() => null);
      return;
    }

    const res = await fetch(attachment.url).catch(() => null);
    if (!res || !res.ok) {
      await message.reply("? Failed to download file.").catch(() => null);
      return;
    }

    const text = await res.text();
    const result = await applyRoleFromText({ guild: message.guild, role, mode: pendingRole.mode, text });

    let msg =
      pendingRole.mode === "add"
        ? `Done. Added role **${role.name}** to **${result.count}** user(s).`
        : `Done. Removed role **${role.name}** from **${result.count}** user(s).`;
    if (result.notFound.length) msg += `\nNot found: ${result.notFound.length}`;
    if (result.failed.length) msg += `\nFailed: ${result.failed.length}`;

    const reply = await message.reply(msg).catch(() => null);

    if (message.guild.members.me?.permissions?.has(PermissionsBitField.Flags.ManageMessages)) {
      message.delete().catch(() => null);
      if (reply) setTimeout(() => reply.delete().catch(() => null), 15000);
    }
    return;
  }

  // Check for pending DM operations
  const pendingDM = pendingDMOps.get(key);
  if (pendingDM) {
    if (pendingDM.channelId !== message.channel.id) return;
    if (pendingDM.expiresAt <= Date.now()) {
      pendingDMOps.delete(key);
      await message.reply("❌ Bulk DM request expired. Please try again.").catch(() => null);
      return;
    }

    const txtAttachment = message.attachments.find((a) => a.name && a.name.toLowerCase().endsWith(".txt"));
    if (!txtAttachment) return;

    pendingDMOps.delete(key);

    const res = await fetch(txtAttachment.url).catch(() => null);
    if (!res || !res.ok) {
      await message.reply("? Failed to download file.").catch(() => null);
      return;
    }

    const text = await res.text();
    
    // Collect any media files (non-.txt attachments)
    const mediaFiles = Array.from(message.attachments.values()).filter((a) => !a.name || !a.name.toLowerCase().endsWith(".txt")).map((a) => a.url);
    
    const result = await sendBulkDMs({ guild: message.guild, client, messageContent: pendingDM.messageContent, text, files: mediaFiles });

    let msg = `Done. Sent DMs to **${result.sent}** user(s)${mediaFiles.length > 0 ? ` with **${mediaFiles.length}** file(s)` : ""}.`;
    if (result.notFound.length) msg += `\nNot found: ${result.notFound.length}`;
    if (result.failed.length) msg += `\nFailed (DMs disabled): ${result.failed.length}`;

    const reply = await message.reply(msg).catch(() => null);

    if (message.guild.members.me?.permissions?.has(PermissionsBitField.Flags.ManageMessages)) {
      message.delete().catch(() => null);
      if (reply) setTimeout(() => reply.delete().catch(() => null), 15000);
    }
    return;
  }
});

client.once(Events.ClientReady, () => {
  console.log(`✅ Logged in as ${client.user.tag}`);

  setInterval(() => {
    processReminders().catch(() => null);
  }, config.reminderTickMs || 5000);
});

// ---- Slash commands ----
client.on(Events.InteractionCreate, async (interaction) => {
  // Chat input commands
  if (interaction.isChatInputCommand()) {
    const command = client.commands.get(interaction.commandName);
    if (!command) return;
    try {
      await command.execute(interaction, { REMINDERS_PATH, TICKETS_PATH, readJson, writeJson, config, pendingDMOps });
    } catch (err) {
      console.error(err);
      const msg = "❌ Something went wrong running that command.";
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp({ content: msg, flags: MessageFlags.Ephemeral });
      } else {
        await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
      }
    }
  }

    // Select menus
  if (interaction.isStringSelectMenu()) {
    try {
      if (interaction.customId === "ticket_type") {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const db = readJson(TICKETS_PATH);
        const setup = db.setups[interaction.channelId];
        if (!setup) return interaction.editReply("Ticket system is not configured in this channel.");

        const existing = interaction.guild.channels.cache.find(
          (c) =>
            c.type === ChannelType.GuildText &&
            c.name.includes(config.ticketChannelPrefix) &&
            c.permissionOverwrites?.cache?.has(interaction.user.id)
        );
        if (existing) return interaction.editReply(`You already have an open ticket: <#${existing.id}>`);

        const typeId = interaction.values[0];
        const ch = await createTicketChannel({
          guild: interaction.guild,
          opener: interaction.member,
          setup,
          typeId,
        });

        return interaction.editReply(`Ticket created: <#${ch.id}>`);
      }

      if (interaction.customId === "modpanel:reaction_scope_select") {
        const scope = interaction.values[0];
        const modal = new ModalBuilder()
          .setCustomId(`modpanel:reaction_link:${scope}`)
          .setTitle("Reaction Report");
        const linkInput = new TextInputBuilder()
          .setCustomId("message_link")
          .setLabel("Message link")
          .setStyle(TextInputStyle.Short)
          .setRequired(true);
        modal.addComponents(new ActionRowBuilder().addComponents(linkInput));
        await interaction.showModal(modal);
        return;
      }
    } catch (e) {
      console.error(e);
      if (!interaction.replied) {
        await interaction.reply({ content: "Select action failed.", flags: MessageFlags.Ephemeral }).catch(() => null);
      }
    }
  }
// Role select menu (mod panel)
  if (interaction.isRoleSelectMenu()) {
    try {
      if (interaction.customId === "modpanel:roles_add_select" || interaction.customId === "modpanel:roles_remove_select") {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const roleId = interaction.values[0];
        const role = await interaction.guild.roles.fetch(roleId).catch(() => null);
        if (!role) return interaction.editReply("❌ Role not found.");

        const mode = interaction.customId === "modpanel:roles_add_select" ? "add" : "remove";
        const key = `${interaction.guildId}:${interaction.user.id}`;
        pendingRoleOps.set(key, {
          mode,
          roleId,
          channelId: interaction.channelId,
          expiresAt: Date.now() + 2 * 60 * 1000,
        });

        setTimeout(() => {
          const cur = pendingRoleOps.get(key);
          if (cur && cur.expiresAt <= Date.now()) pendingRoleOps.delete(key);
        }, 2 * 60 * 1000 + 1000);

        return interaction.editReply(
          `✅ Role selected: **${role.name}**.\nNow upload a **.txt** file in this channel within 2 minutes.`
        );
      }
    } catch (e) {
      console.error(e);
      if (!interaction.replied) {
        await interaction.reply({ content: "❌ Role select failed.", flags: MessageFlags.Ephemeral }).catch(() => null);
      }
    }
  }

  // Modals (mod panel)
  if (interaction.isModalSubmit()) {
    try {
      if (interaction.customId === "modpanel:ticket_setup") {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const channelInput = interaction.fields.getTextInputValue("channel");
        const categoryInput = interaction.fields.getTextInputValue("category");
        const staffInput = interaction.fields.getTextInputValue("staff_role");

        const channelId = parseIdFromMention(channelInput, "channel");
        const categoryId = categoryInput ? parseIdFromMention(categoryInput, "channel") : null;
        const staffRoleId = parseIdFromMention(staffInput, "role");

        if (!channelId) return interaction.editReply("Invalid channel.");
        if (!staffRoleId) return interaction.editReply("Invalid staff role.");

        const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
        if (!channel || !channel.isTextBased()) return interaction.editReply("Channel must be a text channel.");

        if (categoryId) {
          const cat = await interaction.guild.channels.fetch(categoryId).catch(() => null);
          if (!cat || cat.type !== ChannelType.GuildCategory) return interaction.editReply("Category must be a category channel.");
        }

        const db = readJson(TICKETS_PATH);
        db.setups[channel.id] = {
          channelId: channel.id,
          categoryId: categoryId || null,
          staffRoleIds: [staffRoleId],
          createdBy: interaction.user.id,
          createdAt: Date.now(),
        };
        writeJson(TICKETS_PATH, db);

        const embed = new EmbedBuilder()
          .setTitle("Support Tickets")
          .setDescription("Click the button below to create a ticket.")
          .addFields({ name: "Staff", value: `<@&${staffRoleId}>` });

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("ticket_create").setLabel("Create Ticket").setStyle(ButtonStyle.Primary)
        );

        await channel.send({ embeds: [embed], components: [row] });
        return interaction.editReply(`Ticket panel deployed in <#${channel.id}>`);
      }

      if (interaction.customId === "modpanel:reminder_add") {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const userInput = interaction.fields.getTextInputValue("user");
        const when = interaction.fields.getTextInputValue("when");
        const note = interaction.fields.getTextInputValue("note");

        const userId = await resolveUserId(interaction.guild, userInput);
        if (!userId) return interaction.editReply("Invalid user.");

        const ms = parseDurationToMs(when);
        if (!ms) return interaction.editReply("Invalid time. Use like 10m, 2h, 1d, 45s.");

        const db = readJson(REMINDERS_PATH);
        const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        db.reminders.push({
          id,
          guildId: interaction.guildId,
          channelId: interaction.channelId,
          userId,
          note,
          dueAt: Date.now() + ms,
          createdBy: interaction.user.id,
          createdAt: Date.now(),
          sent: false,
        });
        writeJson(REMINDERS_PATH, db);

        return interaction.editReply(`Reminder set for <@${userId}> in ${when}. (id: ${id})`);
      }

      if (interaction.customId.startsWith("modpanel:reaction_link:")) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const scope = interaction.customId.split(":")[2];
        const link = interaction.fields.getTextInputValue("message_link");
        const parsed = parseMessageLink(link);
        if (!parsed) return interaction.editReply("Invalid message link.");
        if (parsed.guildId !== interaction.guildId) return interaction.editReply("Link is from a different server.");

        const channel = await interaction.guild.channels.fetch(parsed.channelId).catch(() => null);
        if (!channel || !channel.isTextBased()) return interaction.editReply("Cannot access that channel.");

        const msg = await channel.messages.fetch(parsed.messageId).catch(() => null);
        if (!msg) return interaction.editReply("Cannot fetch that message.");

        const reactedUserIds = new Set();
        for (const reaction of msg.reactions.cache.values()) {
          const users = await reaction.users.fetch().catch(() => null);
          if (!users) continue;
          for (const [uid, user] of users) {
            if (!user.bot) reactedUserIds.add(uid);
          }
        }

        if (scope === "reacted") {
          const lines = [];
          for (const uid of reactedUserIds) {
            const member = await interaction.guild.members.fetch(uid).catch(() => null);
            if (member?.user) {
              lines.push(formatUserLine(member.user));
            } else {
              const user = await interaction.client.users.fetch(uid).catch(() => null);
              if (user) lines.push(formatUserLine(user));
            }
          }
          lines.sort((a, b) => a.localeCompare(b));

          const file = new AttachmentBuilder(Buffer.from(lines.join("\n") || "(none)", "utf8"), {
            name: "reacted.txt",
          });
          return interaction.editReply({ content: "Export complete.", files: [file] });
        }

        if (scope === "nonreacted") {
          await interaction.guild.members.fetch().catch(() => null);
          const lines = interaction.guild.members.cache
            .filter((m) => !m.user.bot && !reactedUserIds.has(m.id))
            .map((m) => formatUserLine(m.user))
            .sort((a, b) => a.localeCompare(b));

          const file = new AttachmentBuilder(Buffer.from(lines.join("\n") || "(none)", "utf8"), {
            name: "non_reacted.txt",
          });
          return interaction.editReply({ content: "Export complete.", files: [file] });
        }

        return interaction.editReply("Invalid reaction scope.");
      }
    } catch (e) {
      console.error(e);
      if (!interaction.replied) {
        await interaction.reply({ content: "Modal action failed.", flags: MessageFlags.Ephemeral }).catch(() => null);
      }
    }
  }

  // Buttons
  if (interaction.isButton()) {
    try {
      if (interaction.customId.startsWith("modpanel:")) {
        if (interaction.customId === "modpanel:ticket_setup") {
          const modal = new ModalBuilder().setCustomId("modpanel:ticket_setup").setTitle("Ticket Setup");
          const channelInput = new TextInputBuilder()
            .setCustomId("channel")
            .setLabel("Panel channel (mention or ID)")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          const categoryInput = new TextInputBuilder()
            .setCustomId("category")
            .setLabel("Category (optional, mention or ID)")
            .setStyle(TextInputStyle.Short)
            .setRequired(false);
          const staffInput = new TextInputBuilder()
            .setCustomId("staff_role")
            .setLabel("Staff role (mention or ID)")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          modal.addComponents(
            new ActionRowBuilder().addComponents(channelInput),
            new ActionRowBuilder().addComponents(categoryInput),
            new ActionRowBuilder().addComponents(staffInput)
          );
          await interaction.showModal(modal);
          return;
        }
        if (interaction.customId === "modpanel:reminder_add") {
          const modal = new ModalBuilder().setCustomId("modpanel:reminder_add").setTitle("Add Reminder");
          const userInput = new TextInputBuilder()
            .setCustomId("user")
            .setLabel("User (mention or ID)")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          const whenInput = new TextInputBuilder()
            .setCustomId("when")
            .setLabel("When (e.g. 10m, 2h, 1d)")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          const noteInput = new TextInputBuilder()
            .setCustomId("note")
            .setLabel("Reminder note")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true);
          modal.addComponents(
            new ActionRowBuilder().addComponents(userInput),
            new ActionRowBuilder().addComponents(whenInput),
            new ActionRowBuilder().addComponents(noteInput)
          );
          await interaction.showModal(modal);
          return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const backRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("modpanel:back").setLabel("Back").setStyle(ButtonStyle.Secondary)
        );

        if (interaction.customId === "modpanel:back") {
          return interaction.editReply(buildMainPanel());
        }
        if (interaction.customId === "modpanel:tickets") {
          const embed = new EmbedBuilder().setTitle("Tickets").setDescription("Setup ticket panel.");
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("modpanel:ticket_setup").setLabel("Setup Panel").setStyle(ButtonStyle.Primary)
          );
          return interaction.editReply({ embeds: [embed], components: [row, backRow] });
        }
        if (interaction.customId === "modpanel:purge") {
          const embed = new EmbedBuilder().setTitle("Purge").setDescription("Choose amount to delete.");
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("modpanel:purge:10").setLabel("10").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("modpanel:purge:25").setLabel("25").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("modpanel:purge:50").setLabel("50").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("modpanel:purge:100").setLabel("100").setStyle(ButtonStyle.Danger)
          );
          return interaction.editReply({ embeds: [embed], components: [row, backRow] });
        }
        if (interaction.customId === "modpanel:roles") {
          const embed = new EmbedBuilder().setTitle("Roles").setDescription("Add/remove role from TXT list.");
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("modpanel:roles_add").setLabel("Add Role").setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId("modpanel:roles_remove").setLabel("Remove Role").setStyle(ButtonStyle.Secondary)
          );
          return interaction.editReply({ embeds: [embed], components: [row, backRow] });
        }
        if (interaction.customId === "modpanel:roles_add" || interaction.customId === "modpanel:roles_remove") {
          const menu = new RoleSelectMenuBuilder()
            .setCustomId(interaction.customId === "modpanel:roles_add" ? "modpanel:roles_add_select" : "modpanel:roles_remove_select")
            .setPlaceholder("Select a role")
            .setMinValues(1)
            .setMaxValues(1);
          const row = new ActionRowBuilder().addComponents(menu);
          return interaction.editReply({ content: "Select a role:", components: [row, backRow] });
        }
        if (interaction.customId === "modpanel:reminders") {
          const embed = new EmbedBuilder().setTitle("Reminders").setDescription("Create a reminder.");
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("modpanel:reminder_add").setLabel("Add Reminder").setStyle(ButtonStyle.Primary)
          );
          return interaction.editReply({ embeds: [embed], components: [row, backRow] });
        }
        if (interaction.customId === "modpanel:reactions") {
          const embed = new EmbedBuilder().setTitle("Reactions").setDescription("Choose report type.");
          const row = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId("modpanel:reaction_scope_select")
              .setPlaceholder("Select report")
              .addOptions(
                { label: "Reacted", value: "reacted" },
                { label: "Non Reacted", value: "nonreacted" }
              )
          );
          return interaction.editReply({ embeds: [embed], components: [row, backRow] });
        }
        if (interaction.customId === "modpanel:analytics") {
          return interaction.editReply({ content: "This panel action is not implemented yet.", components: [backRow] });
        }
        if (interaction.customId.startsWith("modpanel:purge:")) {
          const amount = parseInt(interaction.customId.split(":")[2], 10);
          const botPerms = interaction.appPermissions;
          if (!botPerms || !botPerms.has(PermissionFlagsBits.ManageMessages)) {
            return interaction.editReply("I need Manage Messages permission.");
          }
          const fetched = await interaction.channel.messages.fetch({ limit: amount }).catch(() => null);
          if (!fetched) return interaction.editReply("Cannot fetch messages.");
          const deleted = await interaction.channel.bulkDelete(fetched, true).catch(() => null);
          return interaction.editReply(`Deleted ${deleted ? deleted.size : 0} message(s).`);
        }
      }

      if (interaction.customId === "ticket_create") {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const db = readJson(TICKETS_PATH);
        const setup = db.setups[interaction.channelId];
        if (!setup) return interaction.editReply("Ticket system is not configured in this channel.");

        const existing = interaction.guild.channels.cache.find(
          (c) =>
            c.type === ChannelType.GuildText &&
            c.name.includes(config.ticketChannelPrefix) &&
            c.permissionOverwrites?.cache?.has(interaction.user.id)
        );
        if (existing) return interaction.editReply(`You already have an open ticket: <#${existing.id}>`);

        const menu = new StringSelectMenuBuilder()
          .setCustomId("ticket_type")
          .setPlaceholder("Select ticket type")
          .addOptions(TICKET_TYPES.map((t) => ({ label: t.label, value: t.id })));

        const row = new ActionRowBuilder().addComponents(menu);
        return interaction.editReply({ content: "Choose ticket type:", components: [row] });
      }

      if (interaction.customId === "ticket_close") {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(renderProgress("Working", 10));

        const canClose =
          interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageChannels) ||
          interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageMessages);
        if (!canClose) return interaction.editReply("You do not have permission to close tickets.");

        const ch = interaction.channel;
        await ch.setName(`${ch.name}-closed`).catch(() => null);
        await ch.permissionOverwrites.edit(interaction.guild.roles.everyone, { ViewChannel: false }).catch(() => null);
        await ch.send({ content: "Ticket closed by staff. This channel will be deleted shortly." });
        await interaction.editReply("Closed. Deleting channel...");
        setTimeout(() => ch.delete("Ticket closed").catch(() => null), 3000);
        return;
      }
    } catch (e) {
      console.error(e);
      if (!interaction.replied) {
        await interaction.reply({ content: "Button action failed.", flags: MessageFlags.Ephemeral }).catch(() => null);
      }
    }
  }
});

client.login(process.env.DISCORD_TOKEN);

