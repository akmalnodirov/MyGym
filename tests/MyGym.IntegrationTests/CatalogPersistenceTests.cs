using Microsoft.EntityFrameworkCore;
using MyGym.Modules.ExerciseCatalog.Domain;
using MyGym.Modules.ExerciseCatalog.Infrastructure;
using Shouldly;

namespace MyGym.IntegrationTests;

[Collection(nameof(PostgresCollection))]
public class CatalogPersistenceTests(PostgresFixture fixture)
{
    [Fact]
    public async Task Seeding_inserts_the_whole_catalog()
    {
        await using var context = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(context, CancellationToken.None);

        (await context.Exercises.CountAsync(TestContext.Current.CancellationToken))
            .ShouldBeGreaterThanOrEqualTo(26);
    }

    [Fact]
    public async Task Seeding_twice_does_not_duplicate_exercises()
    {
        await using var context = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(context, CancellationToken.None);
        var afterFirst = await context.Exercises.CountAsync(TestContext.Current.CancellationToken);

        await CatalogSeeder.SeedAsync(context, CancellationToken.None);

        (await context.Exercises.CountAsync(TestContext.Current.CancellationToken)).ShouldBe(afterFirst);
    }

    // The live catalog was seeded before Russian names existed: a startup must add them.
    [Fact]
    public async Task Seeding_adds_Russian_names_to_an_existing_catalog()
    {
        await using var context = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(context, CancellationToken.None);
        await DropRussianNameAsync(context, "pec-deck");

        await using var restarted = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(restarted, CancellationToken.None);

        await using var check = fixture.CreateCatalogContext();
        var pecDeck = await check.Exercises.AsNoTracking()
            .SingleAsync(e => e.Slug == "pec-deck", TestContext.Current.CancellationToken);
        pecDeck.Names.Single(n => n.LanguageCode == "ru").Value.ShouldNotBeNullOrWhiteSpace();
        pecDeck.NameFor("uz").ShouldBe("Pek-dek");
    }

    [Fact]
    public async Task Seeding_twice_adds_no_duplicate_names()
    {
        await using var first = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(first, CancellationToken.None);
        await using var second = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(second, CancellationToken.None);

        await using var check = fixture.CreateCatalogContext();
        var exercises = await check.Exercises.AsNoTracking().ToListAsync(TestContext.Current.CancellationToken);
        foreach (var exercise in exercises)
        {
            exercise.Names.GroupBy(n => n.LanguageCode).ShouldAllBe(g => g.Count() == 1, exercise.Slug);
        }
    }

    // SearchAsync projects through NameFor, so this is the path the Mini App's name lookup takes.
    [Fact]
    public async Task A_language_without_a_name_falls_back_to_English()
    {
        await using var context = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(context, CancellationToken.None);
        await DropRussianNameAsync(context, "leg-press");

        await using var check = fixture.CreateCatalogContext();
        var legPress = await check.Exercises.AsNoTracking()
            .SingleAsync(e => e.Slug == "leg-press", TestContext.Current.CancellationToken);
        legPress.NameFor("ru").ShouldBe("Leg Press");

        await using var restore = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(restore, CancellationToken.None);
    }

    private static Task<int> DropRussianNameAsync(CatalogDbContext context, string slug) =>
        context.Database.ExecuteSqlRawAsync(
            $"DELETE FROM {CatalogDbContext.Schema}.exercise_names WHERE language_code = 'ru' " +
            $"AND exercise_id = (SELECT id FROM {CatalogDbContext.Schema}.exercises WHERE slug = {{0}})",
            [slug], TestContext.Current.CancellationToken);

    [Fact]
    public async Task A_seeded_exercise_round_trips_its_names_muscles_and_aliases()
    {
        await using var context = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(context, CancellationToken.None);

        var squat = await context.Exercises.AsNoTracking()
            .SingleAsync(e => e.Slug == "back-squat", TestContext.Current.CancellationToken);

        squat.MovementPattern.ShouldBe(MovementPattern.Squat);
        squat.Equipment.ShouldBe(Equipment.Barbell);
        squat.PrimaryMuscles.ShouldContain(MuscleGroup.Quads);
        squat.SecondaryMuscles.ShouldContain(MuscleGroup.Glutes);
        squat.NameFor("uz").ShouldBe("Shtanga bilan o'tirib turish");
        squat.NameFor("en").ShouldBe("Back Squat");
        squat.Aliases.ShouldContain("squat");
    }

    [Fact]
    public async Task Slugs_are_unique_in_the_database()
    {
        await using var context = fixture.CreateCatalogContext();
        await CatalogSeeder.SeedAsync(context, CancellationToken.None);

        context.Exercises.Add(Exercise.Create(
            "back-squat", MovementPattern.Squat, [MuscleGroup.Quads], [], Equipment.Barbell,
            [ExerciseName.Create("en", "Duplicate").Value], []).Value);

        var exception = await Should.ThrowAsync<DbUpdateException>(() => context.SaveChangesAsync());
        exception.InnerException!.Message.ShouldContain("slug");
    }
}
