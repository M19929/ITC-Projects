/* ============================================================================
   LittleNestDB - schema (01 of 02)
   ----------------------------------------------------------------------------
   Generated from the EF Core migrations that the Commerce service owns
   (services/commerce/LittleNest.Commerce.DAL/Migrations). It is idempotent:
   every migration runs only if it is not yet recorded in __EFMigrationsHistory,
   so this script, `dotnet ef database update` and Commerce's auto-migration
   can be mixed safely on the same database.

   Contents: the 31 tables of the team's reference design (SQLQuery1.sql),
   42 foreign keys, the 5 unique indexes, the 13 domain CHECK constraints and
   UTC timestamp defaults (getutcdate()).

   Regenerate after a model change:
     dotnet ef migrations script --idempotent \
       --project services/commerce/LittleNest.Commerce.DAL \
       --startup-project services/commerce/LittleNest.Commerce.DAL \
       --context LittleNestDbContext -o database/01-schema.sql
   (then put this header back).

   Run with:  sqlcmd -S localhost,1433 -U sa -C -i database/01-schema.sql
   ============================================================================ */

IF DB_ID(N'LittleNestDB') IS NULL
    CREATE DATABASE [LittleNestDB];
GO

USE [LittleNestDB];
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [AgeGroups] (
        [AgeGroupID] int NOT NULL IDENTITY,
        [GroupName] nvarchar(100) NOT NULL,
        [MinAgeMonths] int NOT NULL,
        [MaxAgeMonths] int NOT NULL,
        CONSTRAINT [PK__AgeGroup__5B9B0B755D90631C] PRIMARY KEY ([AgeGroupID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Categories] (
        [CategoryID] int NOT NULL IDENTITY,
        [CategoryName] nvarchar(100) NOT NULL,
        [Description] nvarchar(max) NULL,
        [ParentCategoryID] int NULL,
        CONSTRAINT [PK__Categori__19093A2BC47549E5] PRIMARY KEY ([CategoryID]),
        CONSTRAINT [FK_Categories_Parent] FOREIGN KEY ([ParentCategoryID]) REFERENCES [Categories] ([CategoryID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Materials] (
        [MaterialID] int NOT NULL IDENTITY,
        [MaterialName] nvarchar(100) NOT NULL,
        [Description] nvarchar(max) NULL,
        CONSTRAINT [PK__Material__C5061317052470E7] PRIMARY KEY ([MaterialID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Users] (
        [UserID] int NOT NULL IDENTITY,
        [FullName] nvarchar(150) NOT NULL,
        [Email] nvarchar(150) NOT NULL,
        [PasswordHash] nvarchar(255) NOT NULL,
        [Phone] nvarchar(20) NULL,
        [Role] nvarchar(30) NOT NULL,
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK__Users__1788CCAC8215762A] PRIMARY KEY ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Addresses] (
        [AddressID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [City] nvarchar(100) NOT NULL,
        [Street] nvarchar(150) NOT NULL,
        [BuildingNumber] nvarchar(20) NULL,
        [ApartmentNumber] nvarchar(20) NULL,
        [PostalCode] nvarchar(20) NULL,
        CONSTRAINT [PK__Addresse__091C2A1B31CA801B] PRIMARY KEY ([AddressID]),
        CONSTRAINT [FK_Addresses_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Carts] (
        [CartID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK__Carts__51BCD797AFE90C90] PRIMARY KEY ([CartID]),
        CONSTRAINT [FK_Carts_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ChildProfiles] (
        [ChildID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [ChildName] nvarchar(100) NOT NULL,
        [DateOfBirth] date NOT NULL,
        [Gender] nvarchar(20) NULL,
        [Interests] nvarchar(max) NULL,
        CONSTRAINT [PK__ChildPro__BEFA0736AAF02399] PRIMARY KEY ([ChildID]),
        CONSTRAINT [FK_ChildProfiles_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ProductComparisons] (
        [ComparisonID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK__ProductC__6E1F99B76F56B513] PRIMARY KEY ([ComparisonID]),
        CONSTRAINT [FK_ProductComparisons_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Sellers] (
        [SellerID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [StoreName] nvarchar(150) NOT NULL,
        [StoreDescription] nvarchar(max) NULL,
        [ApprovalStatus] nvarchar(30) NULL,
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK__Sellers__7FE3DBA13886D95D] PRIMARY KEY ([SellerID]),
        CONSTRAINT [FK_Sellers_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Wishlists] (
        [WishlistID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK__Wishlist__233189CBE04471FF] PRIMARY KEY ([WishlistID]),
        CONSTRAINT [FK_Wishlists_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Orders] (
        [OrderID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [AddressID] int NOT NULL,
        [OrderDate] datetime2 NULL DEFAULT ((getutcdate())),
        [TotalAmount] decimal(10,2) NOT NULL,
        [OrderStatus] nvarchar(50) NOT NULL,
        CONSTRAINT [PK__Orders__C3905BAF4C17A6F1] PRIMARY KEY ([OrderID]),
        CONSTRAINT [FK_Orders_Addresses] FOREIGN KEY ([AddressID]) REFERENCES [Addresses] ([AddressID]),
        CONSTRAINT [FK_Orders_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [AIConversations] (
        [ConversationID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [ChildID] int NULL,
        [StartedAt] datetime2 NULL DEFAULT ((getutcdate())),
        [ConversationTitle] nvarchar(255) NULL,
        CONSTRAINT [PK__AIConver__C050D8970B4B3DEF] PRIMARY KEY ([ConversationID]),
        CONSTRAINT [FK_AIConversations_ChildProfiles] FOREIGN KEY ([ChildID]) REFERENCES [ChildProfiles] ([ChildID]),
        CONSTRAINT [FK_AIConversations_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Recommendations] (
        [RecommendationID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [ChildID] int NULL,
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        [RecommendationReason] nvarchar(max) NULL,
        CONSTRAINT [PK__Recommen__AA15BEC4728927F9] PRIMARY KEY ([RecommendationID]),
        CONSTRAINT [FK_Recommendations_ChildProfiles] FOREIGN KEY ([ChildID]) REFERENCES [ChildProfiles] ([ChildID]),
        CONSTRAINT [FK_Recommendations_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Products] (
        [ProductID] int NOT NULL IDENTITY,
        [ProductName] nvarchar(200) NOT NULL,
        [Description] nvarchar(max) NULL,
        [Price] decimal(10,2) NOT NULL,
        [MinAgeMonths] int NULL,
        [MaxAgeMonths] int NULL,
        [StockQuantity] int NOT NULL,
        [SKU] nvarchar(100) NULL,
        [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        [SellerID] int NOT NULL,
        [CategoryID] int NOT NULL,
        CONSTRAINT [PK__Products__B40CC6ED1697255A] PRIMARY KEY ([ProductID]),
        CONSTRAINT [FK_Products_Categories] FOREIGN KEY ([CategoryID]) REFERENCES [Categories] ([CategoryID]),
        CONSTRAINT [FK_Products_Sellers] FOREIGN KEY ([SellerID]) REFERENCES [Sellers] ([SellerID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Payments] (
        [PaymentID] int NOT NULL IDENTITY,
        [OrderID] int NOT NULL,
        [Amount] decimal(10,2) NOT NULL,
        [PaymentMethod] nvarchar(50) NOT NULL,
        [PaymentStatus] nvarchar(50) NOT NULL,
        [TransactionReference] nvarchar(255) NULL,
        [PaymentDate] datetime2 NULL,
        CONSTRAINT [PK__Payments__9B556A581569C5EC] PRIMARY KEY ([PaymentID]),
        CONSTRAINT [FK_Payments_Orders] FOREIGN KEY ([OrderID]) REFERENCES [Orders] ([OrderID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [SellerOrders] (
        [SellerOrderID] int NOT NULL IDENTITY,
        [OrderID] int NOT NULL,
        [SellerID] int NOT NULL,
        [Subtotal] decimal(10,2) NOT NULL,
        [Status] nvarchar(50) NOT NULL,
        CONSTRAINT [PK__SellerOr__EE1F8CF4270A9ECE] PRIMARY KEY ([SellerOrderID]),
        CONSTRAINT [FK_SellerOrders_Orders] FOREIGN KEY ([OrderID]) REFERENCES [Orders] ([OrderID]),
        CONSTRAINT [FK_SellerOrders_Sellers] FOREIGN KEY ([SellerID]) REFERENCES [Sellers] ([SellerID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [AIMessages] (
        [MessageID] int NOT NULL IDENTITY,
        [ConversationID] int NOT NULL,
        [SenderType] nvarchar(50) NOT NULL,
        [MessageText] nvarchar(max) NOT NULL,
        [SentAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK__AIMessag__C87C037C97149104] PRIMARY KEY ([MessageID]),
        CONSTRAINT [FK_AIMessages_AIConversations] FOREIGN KEY ([ConversationID]) REFERENCES [AIConversations] ([ConversationID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [CartItems] (
        [CartID] int NOT NULL,
        [ProductID] int NOT NULL,
        [Quantity] int NOT NULL,
        CONSTRAINT [PK_CartItems] PRIMARY KEY ([CartID], [ProductID]),
        CONSTRAINT [FK_CartItems_Carts] FOREIGN KEY ([CartID]) REFERENCES [Carts] ([CartID]),
        CONSTRAINT [FK_CartItems_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ComparisonProducts] (
        [ComparisonID] int NOT NULL,
        [ProductID] int NOT NULL,
        CONSTRAINT [PK_ComparisonProducts] PRIMARY KEY ([ComparisonID], [ProductID]),
        CONSTRAINT [FK_ComparisonProducts_Comparisons] FOREIGN KEY ([ComparisonID]) REFERENCES [ProductComparisons] ([ComparisonID]),
        CONSTRAINT [FK_ComparisonProducts_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [FabricAnalysis] (
        [FabricAnalysisID] int NOT NULL IDENTITY,
        [ProductID] int NOT NULL,
        [AnalysisDate] datetime2 NULL DEFAULT ((getutcdate())),
        [FabricDescription] nvarchar(max) NULL,
        [CottonPercentage] decimal(5,2) NULL,
        [AnalysisResult] nvarchar(max) NULL,
        [SourceType] nvarchar(100) NULL,
        CONSTRAINT [PK__FabricAn__A6BB46BD018D7256] PRIMARY KEY ([FabricAnalysisID]),
        CONSTRAINT [FK_FabricAnalysis_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ProductAgeGroups] (
        [ProductID] int NOT NULL,
        [AgeGroupID] int NOT NULL,
        CONSTRAINT [PK_ProductAgeGroups] PRIMARY KEY ([ProductID], [AgeGroupID]),
        CONSTRAINT [FK_ProductAgeGroups_AgeGroups] FOREIGN KEY ([AgeGroupID]) REFERENCES [AgeGroups] ([AgeGroupID]),
        CONSTRAINT [FK_ProductAgeGroups_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ProductImages] (
        [ImageID] int NOT NULL IDENTITY,
        [ProductID] int NOT NULL,
        [ImageURL] nvarchar(500) NOT NULL,
        [IsPrimary] bit NOT NULL,
        CONSTRAINT [PK__ProductI__7516F4ECE92C8C05] PRIMARY KEY ([ImageID]),
        CONSTRAINT [FK_ProductImages_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ProductMaterials] (
        [ProductID] int NOT NULL,
        [MaterialID] int NOT NULL,
        [Percentage] decimal(5,2) NOT NULL,
        CONSTRAINT [PK_ProductMaterials] PRIMARY KEY ([ProductID], [MaterialID]),
        CONSTRAINT [FK_ProductMaterials_Materials] FOREIGN KEY ([MaterialID]) REFERENCES [Materials] ([MaterialID]),
        CONSTRAINT [FK_ProductMaterials_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ProductSafetyAssessments] (
        [AssessmentID] int NOT NULL IDENTITY,
        [ProductID] int NOT NULL,
        [AssessedAt] datetime2 NULL DEFAULT ((getutcdate())),
        [SafetyStatus] nvarchar(50) NULL,
        [AssessmentResult] nvarchar(max) NULL,
        [SourceReference] nvarchar(500) NULL,
        [ModelVersion] nvarchar(100) NULL,
        CONSTRAINT [PK__ProductS__3D2BF83EA21C581D] PRIMARY KEY ([AssessmentID]),
        CONSTRAINT [FK_ProductSafetyAssessments_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [ProductSuitabilityAssessments] (
        [SuitabilityID] int NOT NULL IDENTITY,
        [ProductID] int NOT NULL,
        [ChildID] int NOT NULL,
        [AssessmentDate] datetime2 NULL DEFAULT ((getutcdate())),
        [SuitabilityStatus] nvarchar(50) NULL,
        [Explanation] nvarchar(max) NULL,
        CONSTRAINT [PK__ProductS__C3830F4D78774848] PRIMARY KEY ([SuitabilityID]),
        CONSTRAINT [FK_ProductSuitability_ChildProfiles] FOREIGN KEY ([ChildID]) REFERENCES [ChildProfiles] ([ChildID]),
        CONSTRAINT [FK_ProductSuitability_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [RecommendationProducts] (
        [RecommendationID] int NOT NULL,
        [ProductID] int NOT NULL,
        [Score] decimal(5,2) NULL,
        [Explanation] nvarchar(max) NULL,
        CONSTRAINT [PK_RecommendationProducts] PRIMARY KEY ([RecommendationID], [ProductID]),
        CONSTRAINT [FK_RecommendationProducts_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID]),
        CONSTRAINT [FK_RecommendationProducts_Recommendations] FOREIGN KEY ([RecommendationID]) REFERENCES [Recommendations] ([RecommendationID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Reviews] (
        [ReviewID] int NOT NULL IDENTITY,
        [UserID] int NOT NULL,
        [ProductID] int NOT NULL,
        [Rating] int NOT NULL,
        [Comment] nvarchar(max) NULL,
        [CreatedAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK__Reviews__74BC79AE96243AEF] PRIMARY KEY ([ReviewID]),
        CONSTRAINT [FK_Reviews_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID]),
        CONSTRAINT [FK_Reviews_Users] FOREIGN KEY ([UserID]) REFERENCES [Users] ([UserID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [WishlistItems] (
        [WishlistID] int NOT NULL,
        [ProductID] int NOT NULL,
        [AddedAt] datetime2 NULL DEFAULT ((getutcdate())),
        CONSTRAINT [PK_WishlistItems] PRIMARY KEY ([WishlistID], [ProductID]),
        CONSTRAINT [FK_WishlistItems_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID]),
        CONSTRAINT [FK_WishlistItems_Wishlists] FOREIGN KEY ([WishlistID]) REFERENCES [Wishlists] ([WishlistID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [OrderItems] (
        [OrderItemID] int NOT NULL IDENTITY,
        [SellerOrderID] int NOT NULL,
        [ProductID] int NOT NULL,
        [Quantity] int NOT NULL,
        [UnitPrice] decimal(10,2) NOT NULL,
        CONSTRAINT [PK__OrderIte__57ED06A16DE68C3C] PRIMARY KEY ([OrderItemID]),
        CONSTRAINT [FK_OrderItems_Products] FOREIGN KEY ([ProductID]) REFERENCES [Products] ([ProductID]),
        CONSTRAINT [FK_OrderItems_SellerOrders] FOREIGN KEY ([SellerOrderID]) REFERENCES [SellerOrders] ([SellerOrderID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [Shipments] (
        [ShipmentID] int NOT NULL IDENTITY,
        [SellerOrderID] int NOT NULL,
        [TrackingNumber] nvarchar(100) NULL,
        [ShippingStatus] nvarchar(50) NOT NULL,
        [ShippedAt] datetime2 NULL,
        [DeliveredAt] datetime2 NULL,
        CONSTRAINT [PK__Shipment__5CAD378D38CDFED8] PRIMARY KEY ([ShipmentID]),
        CONSTRAINT [FK_Shipments_SellerOrders] FOREIGN KEY ([SellerOrderID]) REFERENCES [SellerOrders] ([SellerOrderID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE TABLE [SafetyWarnings] (
        [WarningID] int NOT NULL IDENTITY,
        [AssessmentID] int NOT NULL,
        [WarningText] nvarchar(max) NULL,
        [Severity] nvarchar(50) NULL,
        CONSTRAINT [PK__SafetyWa__214571B8CA97DE7B] PRIMARY KEY ([WarningID]),
        CONSTRAINT [FK_SafetyWarnings_Assessments] FOREIGN KEY ([AssessmentID]) REFERENCES [ProductSafetyAssessments] ([AssessmentID])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Addresses_UserID] ON [Addresses] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AIConversations_ChildID] ON [AIConversations] ([ChildID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AIConversations_UserID] ON [AIConversations] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AIMessages_ConversationID] ON [AIMessages] ([ConversationID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CartItems_ProductID] ON [CartItems] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [UQ__Carts__1788CCADC0EF0DAC] ON [Carts] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Categories_ParentCategoryID] ON [Categories] ([ParentCategoryID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ChildProfiles_UserID] ON [ChildProfiles] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ComparisonProducts_ProductID] ON [ComparisonProducts] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_FabricAnalysis_ProductID] ON [FabricAnalysis] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrderItems_ProductID] ON [OrderItems] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrderItems_SellerOrderID] ON [OrderItems] ([SellerOrderID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_AddressID] ON [Orders] ([AddressID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_UserID] ON [Orders] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_OrderID] ON [Payments] ([OrderID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ProductAgeGroups_AgeGroupID] ON [ProductAgeGroups] ([AgeGroupID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ProductComparisons_UserID] ON [ProductComparisons] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ProductImages_ProductID] ON [ProductImages] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ProductMaterials_MaterialID] ON [ProductMaterials] ([MaterialID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Products_CategoryID] ON [Products] ([CategoryID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Products_SellerID] ON [Products] ([SellerID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UQ__Products__CA1ECF0D854F5B0B] ON [Products] ([SKU]) WHERE [SKU] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ProductSafetyAssessments_ProductID] ON [ProductSafetyAssessments] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ProductSuitabilityAssessments_ChildID] ON [ProductSuitabilityAssessments] ([ChildID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ProductSuitabilityAssessments_ProductID] ON [ProductSuitabilityAssessments] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RecommendationProducts_ProductID] ON [RecommendationProducts] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Recommendations_ChildID] ON [Recommendations] ([ChildID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Recommendations_UserID] ON [Recommendations] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Reviews_ProductID] ON [Reviews] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Reviews_UserID] ON [Reviews] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_SafetyWarnings_AssessmentID] ON [SafetyWarnings] ([AssessmentID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_SellerOrders_OrderID] ON [SellerOrders] ([OrderID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_SellerOrders_SellerID] ON [SellerOrders] ([SellerID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [UQ__Sellers__1788CCADB3D0CF57] ON [Sellers] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Shipments_SellerOrderID] ON [Shipments] ([SellerOrderID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [UQ__Users__A9D10534EA0E4DC4] ON [Users] ([Email]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_WishlistItems_ProductID] ON [WishlistItems] ([ProductID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [UQ__Wishlist__1788CCADD2DBD31E] ON [Wishlists] ([UserID]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209215212_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261209215212_InitialCreate', N'10.0.0');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [SellerOrders] ADD CONSTRAINT [CK_SellerOrders_Subtotal] CHECK ([Subtotal] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [Reviews] ADD CONSTRAINT [CK_Reviews_Rating] CHECK ([Rating] BETWEEN 1 AND 5)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [Products] ADD CONSTRAINT [CK_Products_Age] CHECK ([MinAgeMonths] IS NULL OR [MaxAgeMonths] IS NULL OR [MaxAgeMonths] >= [MinAgeMonths])');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [Products] ADD CONSTRAINT [CK_Products_Price] CHECK ([Price] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [Products] ADD CONSTRAINT [CK_Products_Stock] CHECK ([StockQuantity] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [ProductMaterials] ADD CONSTRAINT [CK_ProductMaterials_Percentage] CHECK ([Percentage] >= 0 AND [Percentage] <= 100)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [Payments] ADD CONSTRAINT [CK_Payments_Amount] CHECK ([Amount] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [Orders] ADD CONSTRAINT [CK_Orders_TotalAmount] CHECK ([TotalAmount] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [OrderItems] ADD CONSTRAINT [CK_OrderItems_Quantity] CHECK ([Quantity] > 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [OrderItems] ADD CONSTRAINT [CK_OrderItems_UnitPrice] CHECK ([UnitPrice] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [FabricAnalysis] ADD CONSTRAINT [CK_FabricAnalysis_Cotton] CHECK ([CottonPercentage] BETWEEN 0 AND 100)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [CartItems] ADD CONSTRAINT [CK_CartItems_Quantity] CHECK ([Quantity] > 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    EXEC(N'ALTER TABLE [AgeGroups] ADD CONSTRAINT [CK_AgeGroups_Age] CHECK ([MinAgeMonths] >= 0 AND [MaxAgeMonths] >= [MinAgeMonths])');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261210002048_AddDomainCheckConstraints'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261210002048_AddDomainCheckConstraints', N'10.0.0');
END;

COMMIT;
GO

