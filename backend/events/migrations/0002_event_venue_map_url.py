from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="event",
            name="venue_map_url",
            field=models.URLField(blank=True, default="", max_length=500),
        ),
    ]
