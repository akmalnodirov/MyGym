using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MyGym.Modules.Identity.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddAppLanguage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "app_language",
                schema: "identity",
                table: "users",
                type: "integer",
                nullable: false,
                defaultValue: 1);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "app_language",
                schema: "identity",
                table: "users");
        }
    }
}
