using MyGym.Modules.ExerciseCatalog.Domain;
using Shouldly;

namespace MyGym.Modules.ExerciseCatalog.Domain.Tests;

public class ExerciseNameBackfillTests
{
    private static Exercise EnglishAndUzbekOnly() =>
        Exercise.Create(
            "pec-deck",
            MovementPattern.Isolation,
            [MuscleGroup.Chest],
            [],
            Equipment.Machine,
            [ExerciseName.Create("en", "Pec Deck").Value, ExerciseName.Create("uz", "Pek-dek").Value],
            []).Value;

    [Fact]
    public void A_missing_name_is_added()
    {
        var exercise = EnglishAndUzbekOnly();

        var added = exercise.AddMissingName(ExerciseName.Create("ru", "Бабочка").Value);

        added.ShouldBeTrue();
        exercise.NameFor("ru").ShouldBe("Бабочка");
        exercise.Names.Count.ShouldBe(3);
    }

    [Fact]
    public void An_existing_name_is_never_overwritten()
    {
        var exercise = EnglishAndUzbekOnly();

        var added = exercise.AddMissingName(ExerciseName.Create("uz", "Other").Value);

        added.ShouldBeFalse();
        exercise.NameFor("uz").ShouldBe("Pek-dek");
        exercise.Names.Count.ShouldBe(2);
    }
}
