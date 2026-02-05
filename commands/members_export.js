const { SlashCommandBuilder, PermissionFlagsBits, AttachmentBuilder, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

function csvEscape(value) {
  const s = value == null ? "" : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("members-export")
    .setDescription("Export server members to CSV (name, username, avatar, roles)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    await interaction.guild.members.fetch().catch(() => null);

    const rows = [];
    rows.push(["name", "username", "avatar", "roles"].join(","));

    for (const member of interaction.guild.members.cache.values()) {
      const name = member.displayName;
      const username = member.user.username;
      const avatar = member.user.displayAvatarURL({ extension: "png", size: 128 });
      const roles = member.roles.cache
        .filter((r) => r.id !== interaction.guild.id)
        .map((r) => r.name)
        .join(" | ");

      rows.push([name, username, avatar, roles].map(csvEscape).join(","));
    }

    const csv = rows.join("\n");
    const file = new AttachmentBuilder(Buffer.from(csv, "utf8"), { name: "members.csv" });

    await interaction.editReply({ content: "✅ Export complete.", files: [file] });
  },
};
