from django.db import migrations, models

DEFAULT_CATEGORIES = [
    ("TECH", "Technology"),
    ("MUSIC", "Music & Festivals"),
    ("BUSINESS", "Business & Networking"),
    ("WORKSHOP", "Creative Workshops"),
    ("EDUCATION", "Education & Seminars"),
    ("CULTURE", "Arts & Culture"),
]


def seed_default_categories(apps, schema_editor):
    EventCategory = apps.get_model("events", "EventCategory")
    for slug, name in DEFAULT_CATEGORIES:
        EventCategory.objects.get_or_create(slug=slug, defaults={"name": name})


def unseed_default_categories(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0002_event_venue_map_url"),
    ]

    operations = [
        migrations.CreateModel(
            name="EventCategory",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("slug", models.CharField(max_length=32, unique=True)),
                ("name", models.CharField(max_length=80)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "verbose_name_plural": "event categories",
                "ordering": ["name", "id"],
            },
        ),
        migrations.AlterField(
            model_name="event",
            name="category",
            field=models.CharField(db_index=True, default="TECH", max_length=32),
        ),
        migrations.RunPython(seed_default_categories, unseed_default_categories),
    ]
