/* ============================================================================
   LittleNestDB - reference data (02 of 02)
   ----------------------------------------------------------------------------
   The lists the React storefront is built on: its 4 age bands, 8 shop
   categories and 24 materials. They mirror ReferenceDataSeeder.cs, which the
   Commerce service runs at every start, so running this script is optional.
   Idempotent: rows are matched by name and only missing ones are inserted.

   NO users, sellers, products or orders are inserted here. Accounts must be
   created through the Identity API so passwords are hashed (PBKDF2) and
   sellers go through approval; product photos must go through the upload API
   so they are validated. Load the demo catalog with:
       node scripts/seed-demo-catalog.mjs
   See docs/DATABASE.md.
   ============================================================================ */

USE [LittleNestDB];
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- Age bands (Newborns -> Toddlers -> Preschool -> Kids), in months
MERGE [AgeGroups] AS t
USING (VALUES
    (N'Newborns (0-12 months)', 0, 12),
    (N'Toddlers (1-3 years)', 12, 36),
    (N'Preschool (3-5 years)', 36, 60),
    (N'Kids (6-9 years)', 72, 108)
) AS s ([GroupName], [MinAgeMonths], [MaxAgeMonths])
ON t.[GroupName] = s.[GroupName]
WHEN NOT MATCHED THEN INSERT ([GroupName], [MinAgeMonths], [MaxAgeMonths]) VALUES (s.[GroupName], s.[MinAgeMonths], s.[MaxAgeMonths]);

-- Shop categories (top level, same order as the storefront)
MERGE [Categories] AS t
USING (VALUES
    (N'Clothing', N'Soft, breathable everyday wear'),
    (N'Educational Toys', N'Montessori-inspired play'),
    (N'Baby Care', N'Gentle bath and skin care'),
    (N'Feeding', N'Bottles, plates and lunch gear'),
    (N'Shoes', N'Flexible soles for growing feet'),
    (N'School Supplies', N'Backpacks and creative kits'),
    (N'Nursery & Sleep', N'Calm, cosy room and sleep essentials'),
    (N'Strollers & Travel', N'Car seats, strollers, carriers and high chairs')
) AS s ([CategoryName], [Description])
ON t.[CategoryName] = s.[CategoryName] AND t.[ParentCategoryID] IS NULL
WHEN NOT MATCHED THEN INSERT ([CategoryName], [Description]) VALUES (s.[CategoryName], s.[Description]);

-- Materials used by product composition (ProductMaterials.Percentage, 0-100)
MERGE [Materials] AS t
USING (VALUES
    (N'Cotton', N'Natural, breathable fibre.'),
    (N'Organic Cotton', N'Cotton grown without synthetic pesticides.'),
    (N'Bamboo', N'Soft viscose fibre made from bamboo.'),
    (N'Polyester', N'Durable synthetic fibre.'),
    (N'Wool', N'Warm natural animal fibre.'),
    (N'Linen', N'Breathable flax fibre.'),
    (N'Recycled Polyester', N'Polyester made from recycled bottles.'),
    (N'Elastane', N'Stretch fibre blended for comfort and fit.'),
    (N'Acrylic', N'Soft, washable synthetic yarn.'),
    (N'Leather', N'Soft natural leather.'),
    (N'Rubber', N'Flexible, grippy rubber.'),
    (N'Natural Rubber', N'Plant-sourced rubber.'),
    (N'Silicone', N'Food-grade silicone, BPA-free.'),
    (N'BPA-free Plastic', N'Plastics free of bisphenol A (PP, Tritan, ABS).'),
    (N'Borosilicate Glass', N'Heat-resistant glass.'),
    (N'Beech Wood', N'Hard, smooth hardwood.'),
    (N'Solid Wood', N'Solid timber (pine, walnut-finish and others).'),
    (N'Aluminium', N'Light metal frames.'),
    (N'Foam', N'Padding foam.'),
    (N'Mesh', N'Breathable mesh fabric.'),
    (N'Paper & Card', N'Paper, card and paper straws.'),
    (N'Wax', N'Non-toxic crayon wax.'),
    (N'Plant-based', N'Plant-based ingredients and bioplastics.'),
    (N'Electronics', N'Sensors and electronic components.')
) AS s ([MaterialName], [Description])
ON t.[MaterialName] = s.[MaterialName]
WHEN NOT MATCHED THEN INSERT ([MaterialName], [Description]) VALUES (s.[MaterialName], s.[Description]);

COMMIT TRANSACTION;
GO

PRINT 'LittleNestDB reference data is in place: 4 age bands, 8 categories, 24 materials.';
GO
