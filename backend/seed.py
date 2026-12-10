from datetime import date
from app import app
from models import db, Vehicle, Maintenance

with app.app_context():
    db.create_all()
    if Vehicle.query.count() == 0:
        vehicles = [
            Vehicle(vehicle_number="MP04AB1234", vehicle_type="Refrigerated Truck", driver_name="Aman Verma", status="Active"),
            Vehicle(vehicle_number="MP04CD5678", vehicle_type="Delivery Van", driver_name="Riya Sharma", status="Active"),
            Vehicle(vehicle_number="MP04EF9012", vehicle_type="Cargo Truck", driver_name="Rahul Patel", status="Inactive"),
            Vehicle(vehicle_number="MP04GH3456", vehicle_type="Refrigerated Truck", driver_name="Neha Jain", status="Active"),
        ]
        db.session.add_all(vehicles)
        db.session.flush()
        db.session.add(Maintenance(vehicle_id=vehicles[0].id, description="Routine engine inspection",
                                   maintenance_date=date.today(), status="Scheduled"))
        db.session.commit()
        print("Demo vehicles and maintenance record created.")
    else:
        print("Database already has vehicles; seed skipped.")
