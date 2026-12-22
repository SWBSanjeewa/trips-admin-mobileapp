import { remove } from "mobx";
import { types } from "mobx-state-tree";
import { cast } from "mobx-state-tree"
import { DEFAULT_SCHEDULE_STATUS, normalizeScheduleStatus } from "../app/schedule-format";


const Booking = types.model({
  id: types.optional(types.string, ""),  
  noOfAdults: types.optional(types.number, 0),
  noOfChildren: types.optional(types.number, 0),
  getInPlace: types.optional(types.string, ""),  
  getOffPlace: types.optional(types.string, "")
})
.actions((self) => ({
  reset() {
      self.id = "";
  }
})
);

const TourSchedule = types.model({
  id: types.optional(types.string, ""),
  tourId: types.optional(types.string, ""),
  vehicleSeatLayoutId: types.optional(types.string, ""), 
  remarks: types.optional(types.string, ""),  
  status: types.optional(types.string, DEFAULT_SCHEDULE_STATUS),   // one of SCHEDULE_STATUSES, or Cancelled
  noOfDays: types.optional(types.string, "1"),
  startDate: types.optional(types.string, ""),
  startTime: types.optional(types.string, ""),
  tags: types.array(types.string),
  price: types.optional(types.number, 0),
  minimumSeats: types.optional(types.number, 0),
  maximumSeats: types.optional(types.number, 0),
  comfortClass: types.optional(types.string, ""),   // Super Luxury, Luxury, Normal
  // "2026-12-19T17:30"; empty when not set.
  bookingStartTime: types.optional(types.string, ""),
  bookingConfirmStartTime: types.optional(types.string, ""),
  tourConfirmEndTime: types.optional(types.string, ""),
  confirmationStartTime: types.optional(types.string, ""), 
  confirmationEndTime: types.optional(types.string, ""),  
  vehicleId: types.optional(types.string, ""),  
  // Chosen by an admin from the tour's preferred vehicles; null until then.
  // { transportServiceId, transportServiceName, vehicleId, vehicleTitle, vehicleType, regNumber, assignedTime, assignedBy (admins only) }
  assignedVehicle: types.optional(types.maybeNull(types.frozen<any>()), null),
  // What happens when and where, sorted by day and time; see app/tour-plan.ts.
  tourPlan: types.optional(types.frozen<any[]>(), []),
  // Only once Cancelled.
  cancelReason: types.optional(types.string, ""),
  cancelledTime: types.optional(types.string, ""),
  cancelledBy: types.optional(types.string, ""),
  driverMobileNumber: types.optional(types.string, ""), 
  bookings: types.array(Booking),
  bookedSeats: types.optional(types.number, 0),     // seats in all bookings together
  transportServiceId: types.optional(types.string, ""),
  transportServiceName: types.optional(types.string, ""),
  transportServiceThemeColor: types.optional(types.string, "#142169")
})
// Every way a schedule is created (list load, edit refresh) gets a current status.
.preProcessSnapshot((snapshot: any) =>
  snapshot ? { ...snapshot, status: normalizeScheduleStatus(snapshot.status) } : snapshot
)
.actions((self) => ({
  reset() {
      console.log("self::"+self);
      self.id = "";
      self.vehicleSeatLayoutId = "";
      self.noOfDays = ""; 
      self.remarks = "";
      self.startDate = "";
      self.startTime = "";
      self.bookingStartTime = "";
      self.bookingConfirmStartTime = "";
      self.tourConfirmEndTime = "";
      self.tags = String[0];
      self.price = 0;
      self.minimumSeats = 0;
      self.maximumSeats = 0;
      self.comfortClass = "";
      self.status = DEFAULT_SCHEDULE_STATUS;
  },
  setTransportServiceId(transportServiceId) {
      self.transportServiceId = transportServiceId;
  },
  setTransportServiceName(transportServiceName) {
    self.transportServiceName = transportServiceName;
  },
  setTransportServiceThemeColor(transportServiceThemeColor) {
    self.transportServiceThemeColor = transportServiceThemeColor;
  },
  setTourId(tourId) {
    self.tourId = tourId;
  },
  setVehicleId(vehicleId) {
    self.vehicleId = vehicleId;
  },
  setStartTime(startTime) {
    self.startTime = startTime;
  },
  setBookingStartTime(bookingStartTime) {
    self.bookingStartTime = bookingStartTime;
  },
  setBookingConfirmStartTime(bookingConfirmStartTime) {
    self.bookingConfirmStartTime = bookingConfirmStartTime;
  },
  setTourConfirmEndTime(tourConfirmEndTime) {
    self.tourConfirmEndTime = tourConfirmEndTime;
  },
  setStartDate(startDate) {
    self.startDate = startDate;
  },
  setNoOfDays(noOfDays) {
    self.noOfDays = noOfDays;
  },
  setRemarks(remarks) {
    self.remarks = remarks;
  },
  setTags(tags){
    self.tags = tags;
  }, 
  addTag(tag){
    self.tags.push(tag);
  }, 
  setVehicleSeatLayoutId(vehicleSeatLayoutId) {
    self.vehicleSeatLayoutId = vehicleSeatLayoutId;
  },
  setPrice(price) {
    self.price = Number(price) || 0;
  },
  setMinimumSeats(minimumSeats) {
    self.minimumSeats = Number(minimumSeats) || 0;
  },
  setMaximumSeats(maximumSeats) {
    self.maximumSeats = Number(maximumSeats) || 0;
  },
  setComfortClass(comfortClass) {
    self.comfortClass = comfortClass || "";
  },
  // Load an existing schedule into the form for editing.
  populate(schedule) {
    self.id = schedule.id || "";
    self.tourId = schedule.tourId || "";
    self.vehicleSeatLayoutId = schedule.vehicleSeatLayoutId || "";
    self.remarks = schedule.remarks || "";
    self.noOfDays = schedule.noOfDays || "1";
    self.startDate = schedule.startDate || "";
    self.startTime = schedule.startTime || "";
    self.bookingStartTime = schedule.bookingStartTime || "";
    self.bookingConfirmStartTime = schedule.bookingConfirmStartTime || "";
    self.tourConfirmEndTime = schedule.tourConfirmEndTime || "";
    self.tags = cast((schedule.tags || []).slice());
    self.price = Number(schedule.price) || 0;
    self.minimumSeats = Number(schedule.minimumSeats) || 0;
    self.maximumSeats = Number(schedule.maximumSeats) || 0;
    self.comfortClass = schedule.comfortClass || "";
    self.status = normalizeScheduleStatus(schedule.status);
  },
  setBookedSeats(bookedSeats) {
    self.bookedSeats = Number(bookedSeats) || 0;
  },
  setStatus(status) {
    self.status = normalizeScheduleStatus(status);
  }
})
);

export default TourSchedule;