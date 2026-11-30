import math
from typing import Optional, Tuple


def validate_coordinates(lat: float, lon: float) -> bool:
    """Reused coordinate bounds validation from sih1656_beach_safety/backend/services/geofence.py."""
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return False
    if math.isnan(lat) or math.isinf(lat) or math.isnan(lon) or math.isinf(lon):
        return False
    if not (-90.0 <= lat <= 90.0):
        return False
    if not (-180.0 <= lon <= 180.0):
        return False
    return True


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS84 points in meters."""
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def verify_geofence(
    plot_lat: float,
    plot_lng: float,
    user_lat: Optional[float],
    user_lng: Optional[float],
    simulated_on_site: bool = False,
    radius_meters: float = 2000.0,
) -> Tuple[str, float, str]:
    """
    Verifies whether the agronomist inspection occurred within the plot's 2 km geofence.
    Returns (geo_status, distance_meters, geo_label).
    """
    if simulated_on_site:
        return ("Verified On-Site", 45.0, "Verified On-Site (45 m)")

    if user_lat is None or user_lng is None or not validate_coordinates(user_lat, user_lng):
        return ("Off-Site Entry", 0.0, "Off-Site Entry (No GPS)")

    dist_m = haversine_meters(plot_lat, plot_lng, user_lat, user_lng)
    if dist_m <= radius_meters:
        return ("Verified On-Site", round(dist_m, 1), f"Verified On-Site ({int(round(dist_m))} m)")

    km = dist_m / 1000.0
    return ("Off-Site Entry", round(dist_m, 1), f"Off-Site Entry ({km:.1f} km)")
