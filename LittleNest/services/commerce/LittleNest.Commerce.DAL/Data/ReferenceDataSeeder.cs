using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Data;

/// <summary>
/// Inserts the catalog reference lists the storefront relies on: materials, the four LittleNest age
/// bands and the top-level shop categories. Neither backend exposes an API to create materials or age
/// groups, so a fresh database would otherwise have none.
/// Idempotent and additive: rows are matched by name; existing rows are never modified. The only removal
/// is the original five age groups of earlier builds, and only when no product references them.
/// </summary>
public static class ReferenceDataSeeder
{
    /// <summary>The storefront's age progression: Newborns → Toddlers → Preschool → Kids.</summary>
    public static readonly (string Name, int Min, int Max)[] AgeBands =
    {
        ("Newborns (0-12 months)", 0, 12),
        ("Toddlers (1-3 years)", 12, 36),
        ("Preschool (3-5 years)", 36, 60),
        ("Kids (6-9 years)", 72, 108),
    };

    private static readonly string[] LegacyAgeGroups =
    {
        "Newborn (0-3 months)", "Infant (3-12 months)", "Toddler (1-3 years)", "Preschool (3-5 years)", "Kids (5-8 years)",
        // The team's original SQLQuery1.sql (see docs/DATABASE.md)
        "Newborn", "Infant", "Toddler", "Preschool", "School Age",
    };

    public static readonly (string Name, string Description)[] Materials =
    {
        ("Cotton", "Natural, breathable fibre."),
        ("Organic Cotton", "Cotton grown without synthetic pesticides."),
        ("Bamboo", "Soft viscose fibre made from bamboo."),
        ("Polyester", "Durable synthetic fibre."),
        ("Wool", "Warm natural animal fibre."),
        ("Linen", "Breathable flax fibre."),
        ("Recycled Polyester", "Polyester made from recycled bottles."),
        ("Elastane", "Stretch fibre blended for comfort and fit."),
        ("Acrylic", "Soft, washable synthetic yarn."),
        ("Leather", "Soft natural leather."),
        ("Rubber", "Flexible, grippy rubber."),
        ("Natural Rubber", "Plant-sourced rubber."),
        ("Silicone", "Food-grade silicone, BPA-free."),
        ("BPA-free Plastic", "Plastics free of bisphenol A (PP, Tritan, ABS)."),
        ("Borosilicate Glass", "Heat-resistant glass."),
        ("Beech Wood", "Hard, smooth hardwood."),
        ("Solid Wood", "Solid timber (pine, walnut-finish and others)."),
        ("Aluminium", "Light metal frames."),
        ("Foam", "Padding foam."),
        ("Mesh", "Breathable mesh fabric."),
        ("Paper & Card", "Paper, card and paper straws."),
        ("Wax", "Non-toxic crayon wax."),
        ("Plant-based", "Plant-based ingredients and bioplastics."),
        ("Electronics", "Sensors and electronic components."),
    };

    public static readonly (string Name, string Description)[] Categories =
    {
        ("Clothing", "Soft, breathable everyday wear"),
        ("Educational Toys", "Montessori-inspired play"),
        ("Baby Care", "Gentle bath and skin care"),
        ("Feeding", "Bottles, plates and lunch gear"),
        ("Shoes", "Flexible soles for growing feet"),
        ("School Supplies", "Backpacks and creative kits"),
        ("Nursery & Sleep", "Calm, cosy room and sleep essentials"),
        ("Strollers & Travel", "Car seats, strollers, carriers and high chairs"),
    };

    public static async Task<(int Materials, int AgeGroups)> SeedAsync(LittleNestDbContext db, CancellationToken ct = default)
    {
        var existingMaterials = (await db.Materials.Select(m => m.MaterialName).ToListAsync(ct)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var newMaterials = Materials.Where(m => !existingMaterials.Contains(m.Name))
            .Select(m => new Material { MaterialName = m.Name, Description = m.Description }).ToList();
        db.Materials.AddRange(newMaterials);

        // Earlier builds seeded five different age groups. Drop them only if no product uses them.
        var bandNames = AgeBands.Select(b => b.Name).ToArray();
        var legacyNames = LegacyAgeGroups.Except(bandNames, StringComparer.OrdinalIgnoreCase).ToArray();
        var legacy = await db.AgeGroups.Where(a => legacyNames.Contains(a.GroupName) && !a.Products.Any()).ToListAsync(ct);
        db.AgeGroups.RemoveRange(legacy);

        var existingGroups = (await db.AgeGroups.Select(a => a.GroupName).ToListAsync(ct)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var newGroups = AgeBands.Where(b => !existingGroups.Contains(b.Name))
            .Select(b => new AgeGroup { GroupName = b.Name, MinAgeMonths = b.Min, MaxAgeMonths = b.Max }).ToList();
        db.AgeGroups.AddRange(newGroups);

        // Shop categories: only into an empty table, so admins stay in charge of the category tree.
        if (!await db.Categories.AnyAsync(ct))
        {
            db.Categories.AddRange(Categories.Select(c => new Category { CategoryName = c.Name, Description = c.Description }));
        }

        await db.SaveChangesAsync(ct);
        return (newMaterials.Count, newGroups.Count);
    }
}
