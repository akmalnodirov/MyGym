using Microsoft.EntityFrameworkCore;
using MyGym.Modules.ExerciseCatalog.Domain;

namespace MyGym.Modules.ExerciseCatalog.Infrastructure;

public static class CatalogSeeder
{
    /// <summary>
    /// Idempotent: matches on slug, so re-running on every startup is safe. It inserts the seed
    /// exercises the database lacks, and adds to stored seed exercises any name in a language they
    /// have none for (how the live catalog got its Russian names). A stored name is never replaced.
    /// </summary>
    public static async Task SeedAsync(CatalogDbContext context, CancellationToken ct)
    {
        var seedSlugs = CatalogSeed.Exercises.Select(e => e.Slug).ToList();
        var stored = await context.Exercises
            .Where(e => seedSlugs.Contains(e.Slug))
            .ToDictionaryAsync(e => e.Slug, ct);

        foreach (Exercise seed in CatalogSeed.Exercises)
        {
            if (!stored.TryGetValue(seed.Slug, out var existing))
            {
                await context.Exercises.AddAsync(seed, ct);
                continue;
            }

            // A copy, not the seed's own instance: the seed list is static, and EF must never see one
            // owned name instance under two owners.
            foreach (ExerciseName name in seed.Names)
            {
                existing.AddMissingName(ExerciseName.Create(name.LanguageCode, name.Value).Value);
            }
        }

        if (context.ChangeTracker.HasChanges())
            await context.SaveChangesAsync(ct);
    }
}
