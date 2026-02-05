const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

async function downloadTextFile(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to download attachment");
  return await res.text();
}

function parseLines(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
}

function normalizeTagLike(line) {
  return line.toLowerCase();
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("roles-add-from-file")
    .setDescription("Add a role to users from a .txt file (one per line: username / username#1234 / userId)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addRoleOption((opt) => opt.setName("role").setDescription("Role to add").setRequired(true))
    .addAttachmentOption((opt) => opt.setName("file").setDescription("TXT file").setRequired(true)),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const role = interaction.options.getRole("role", true);
    const file = interaction.options.getAttachment("file", true);

    if (!file.name.toLowerCase().endsWith(".txt")) {
      return interaction.editReply("❌ Please upload a .txt file.");
    }

    await interaction.guild.members.fetch().catch(() => null);

    const text = await downloadTextFile(file.url);
    const lines = parseLines(text);

    let added = 0;
    const notFound = [];
    const failed = [];

    for (const line of lines) {
      try {
        let member = null;

        // If numeric, treat as userId
        if (/^\d{16,20}$/.test(line)) {
          member = await interaction.guild.members.fetch(line).catch(() => null);
        } else {
          const needle = normalizeTagLike(line);
          member = interaction.guild.members.cache.find((m) => {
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

        if (!member.roles.cache.has(role.id)) {
          await member.roles.add(role);
          added++;
        }
      } catch (e) {
        failed.push(line);
      }
    }

    let msg = `✅ Done. Added role **${role.name}** to **${added}** user(s).`;
    if (notFound.length) msg += `\n⚠️ Not found: ${notFound.length}`;
    if (failed.length) msg += `\n❌ Failed: ${failed.length}`;

    await interaction.editReply(msg);
  },
};
