import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { useStore } from "mobx-store-provider";
import axios from "axios";

import AppStore from "../../../../store/AppStore";
import { bookingSeats, countBookedSeats, groupBookings, isBookingOf, isConfirmed, PassengerBookings } from "../../../../app/schedule-format";
import { formatMoney } from "../../../../services/account";
import { BASE_URL } from "../../../../config";

const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

type Booking = { id: string; name?: string; mobileNumber?: string; bookedBy?: string; seatNumbers?: number[]; status?: string; confirmedTime?: string; paid?: number; refunded?: number; getInPlace?: string; getInLatitude?: string; getInLongitude?: string };

// The money paid for the tour and which account transaction each amount came from. Only admins get it.
type Deposits = {
	total: number;
	currency: string;
	items: { transactionId: string; bookingId: string; mobileNumber?: string; status: string; amount: number; refunded: number }[];
};

const errorMessage = (err: any): string => err?.response?.data?.message || "Please check your connection and try again.";

// Where a person is picked up: the first of their bookings with a place on the map.
type Pickup = { place: string; latitude: number; longitude: number };
const pickupOf = (person: PassengerBookings): Pickup | null => {
	for (const b of person.bookings as Booking[]) {
		const place = (b.getInPlace || "").trim();
		const latitude = Number(b.getInLatitude);
		const longitude = Number(b.getInLongitude);
		if (place && b.getInLatitude && b.getInLongitude && Number.isFinite(latitude) && Number.isFinite(longitude)) return { place, latitude, longitude };
	}
	return null;
};

// A map area that shows every pick-up, with some room around them.
const regionOf = (pickups: Pickup[]) => {
	const lats = pickups.map((p) => p.latitude);
	const lngs = pickups.map((p) => p.longitude);
	const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
	return {
		latitude: (minLat + maxLat) / 2,
		longitude: (minLng + maxLng) / 2,
		latitudeDelta: Math.max((maxLat - minLat) * 1.6, 0.02),
		longitudeDelta: Math.max((maxLng - minLng) * 1.6, 0.02),
	};
};

const plural = (count: number): string => `${count} ${count === 1 ? "seat" : "seats"}`;

// What confirming the user's own bookings on this tour still costs, and their account.
type Payment = { seats: number; price: number; balance: number; currency: string; enough: boolean };

type Props = {
	scheduleId: string;
	// "mine": made by or for the signed-in user. "all": everyone's, which only admins get.
	show: "mine" | "all";
	// The schedule's current status.
	status: string;
	// Only before the tour starts.
	canCancel: boolean;
	// Checks every few seconds whether the status has changed, for instance when an admin opens booking.
	waiting?: boolean;
	// The status is being changed on this page.
	changingStatus?: boolean;
};

const CHECK_EVERY = 10000;

/** The signed-in user's bookings on a schedule, or everyone's: each person once with all their seats. All of them can be cancelled, or one. Reloads whenever the page is shown. */
export const ScheduleBookings = ({ scheduleId, show, status, canCancel, waiting = false, changingStatus = false }: Props): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const route = useRoute<any>();
	const [changingPickup, setChangingPickup] = useState(false);
	const [bookings, setBookings] = useState<Booking[] | null>(null);
	const [cancelled, setCancelled] = useState<Booking[]>([]);
	const [payment, setPayment] = useState<Payment | null>(null);
	const [deposits, setDeposits] = useState<Deposits | null>(null);
	const [loadError, setLoadError] = useState("");
	// The person whose seats are being cancelled.
	const [cancelling, setCancelling] = useState("");
	const [confirming, setConfirming] = useState(false);
	const shown = useRef(false);
	// Only the newest load counts: an older answer could bring a cancelled booking back.
	const latestLoad = useRef(0);

	// Goes up when a change of status starts and ends: a status asked for before that may be the old one.
	const statusVersion = useRef(0);
	const isChanging = useRef(changingStatus);
	useEffect(() => {
		isChanging.current = changingStatus;
		statusVersion.current++;
	}, [changingStatus]);

	const config = () => ({ headers: { Accept: "application/json", token: appStore.user.accessToken } });

	const load = async () => {
		const thisLoad = ++latestLoad.current;
		const isLatest = () => shown.current && thisLoad === latestLoad.current;
		const version = statusVersion.current;
		setLoadError("");
		try {
			const { data } = await client.get(`/tourSchedules/${scheduleId}/bookings`, config());
			if (!Array.isArray(data?.bookings)) throw new Error("Unexpected bookings response");
			if (!isLatest()) return;
			setBookings(data.bookings);
			setCancelled(data.cancelledBookings || []);
			setPayment(data.payment || null);
			setDeposits(data.deposits || null);
			appStore.tourSchedules.setTourScheduleBookedSeats(scheduleId, countBookedSeats(data.bookings));
			// May have been changed on another phone.
			if (isChanging.current || version !== statusVersion.current) return;
			if (typeof data.status === "string") appStore.tourSchedules.setTourScheduleStatus(scheduleId, data.status);
			if (typeof data.bookingStartTime === "string") {
				appStore.tourSchedules.updateTourScheduleFields(scheduleId, { bookingStartTime: data.bookingStartTime });
			}
		} catch (err) {
			console.log(err);
			if (isLatest()) setLoadError(errorMessage(err));
		}
	};

	// Cancelling the tour gives the money back.
	const wasChanging = useRef(changingStatus);
	useEffect(() => {
		if (wasChanging.current && !changingStatus && shown.current) load();
		wasChanging.current = changingStatus;
	}, [changingStatus]);

	useFocusEffect(useCallback(() => {
		shown.current = true;
		load();
		return () => { shown.current = false; };
	}, [scheduleId]));

	useFocusEffect(useCallback(() => {
		if (!waiting) return;
		const timer = setInterval(load, CHECK_EVERY);
		return () => clearInterval(timer);
	}, [scheduleId, waiting]));

	// One seat, the seats without a number, or everything the person booked.
	// They may have booked several times, so this can take several requests.
	const cancelSeats = async (person: PassengerBookings, which: number | "withoutNumber" | "all") => {
		setCancelling(person.key);
		try {
			const affected: Booking[] = which === "all" ? person.bookings
				: which === "withoutNumber" ? person.bookings.filter((b) => !bookingSeats(b).length)
				: person.bookings.filter((b) => bookingSeats(b).includes(which));
			for (const booking of affected) {
				// The last seat of a booking goes with the booking itself.
				const onlySeat = typeof which === "number" && bookingSeats(booking).length > 1;
				const { data } = await client.delete(
					`/tourSchedules/${scheduleId}/bookings/${booking.id}${onlySeat ? `/seats/${which}` : ""}`, config());
				latestLoad.current++;
				setBookings((list) => (onlySeat
					? (list || []).map((b) => (b.id === booking.id ? { ...b, seatNumbers: bookingSeats(b).filter((s) => s !== which) } : b))
					: (list || []).filter((b) => b.id !== booking.id)));
				if (!onlySeat) setCancelled((list) => [...list, booking]);
				appStore.tourSchedules.setTourScheduleBookedSeats(scheduleId, data.bookedSeats);
			}
			// Their price has changed too.
			load();
		} catch (err: any) {
			console.log(err);
			Alert.alert("Could not cancel", errorMessage(err));
			// The list is out of date: cancelled elsewhere, or the tour has started.
			if (err?.response) load();
		} finally {
			setCancelling("");
		}
	};

	// The map page comes back with the new pick-up location; it is saved for all of the user's bookings here.
	const pickupChange = route.params?.pickupChange;
	useEffect(() => {
		if (show !== "mine" || !pickupChange?.place) return;
		navigation.setParams({ pickupChange: undefined });
		(async () => {
			setChangingPickup(true);
			try {
				const { data } = await client.put(`/tourSchedules/${scheduleId}/bookings/pickup`,
					{ getInPlace: pickupChange.place, getInLatitude: pickupChange.latitude, getInLongitude: pickupChange.longitude }, config());
				if (Array.isArray(data?.bookings)) {
					latestLoad.current++;
					setBookings(data.bookings);
				}
			} catch (err: any) {
				console.log(err);
				Alert.alert("Could not change the pick-up location", errorMessage(err));
			} finally {
				setChangingPickup(false);
			}
		})();
	}, [pickupChange?.at]);

	const onChangePickupPress = (person: PassengerBookings) => {
		const current = person.bookings.find((b) => b.getInPlace);
		navigation.navigate("LocationAdd", {
			id: "booking-pickup-change",
			returnroute: "TourScheduleView",
			placeName: current?.getInPlace || "",
			latitude: Number(current?.getInLatitude) || undefined,
			longitude: Number(current?.getInLongitude) || undefined,
		});
	};

	const confirmMine = async () => {
		setConfirming(true);
		try {
			const { data } = await client.put(`/tourSchedules/${scheduleId}/bookings/confirm`, { price: payment?.price }, config());
			if (!Array.isArray(data?.bookings)) throw new Error("Unexpected confirm response");
			// An answer asked for before this would show them as not confirmed.
			latestLoad.current++;
			setBookings(data.bookings);
			setPayment(data.payment || null);
		} catch (err: any) {
			console.log(err);
			Alert.alert("Could not confirm", errorMessage(err));
			// The status, the price or the bookings changed meanwhile.
			if (err?.response) load();
		} finally {
			setConfirming(false);
		}
	};

	const nameOf = (person: PassengerBookings): string => person.name || person.mobileNumber || "this passenger";

	const moneyOf = (person: PassengerBookings, field: "paid" | "refunded"): number => person.bookings.reduce((sum, b) => sum + (b[field] || 0), 0);
	const refundNote = (person: PassengerBookings, text: string): string => (moneyOf(person, "paid") > 0 ? ` ${text}` : "");

	const onCancelPress = (person: PassengerBookings) => {
		const numbers = person.seats.length ? ` (${person.seats.join(", ")})` : "";
		Alert.alert(
			person.seatCount === 1 ? "Cancel this seat?" : `Cancel all ${person.seatCount} seats?`,
			`${plural(person.seatCount)}${numbers} booked for ${nameOf(person)} will be free again.${refundNote(person, "What was paid goes back to the account.")} This can't be undone.`,
			[
				{ text: person.seatCount === 1 ? "Keep seat" : "Keep seats", style: "cancel" },
				{ text: person.seatCount === 1 ? "Cancel seat" : "Cancel all", style: "destructive", onPress: () => cancelSeats(person, "all") },
			],
		);
	};

	const onSeatPress = (person: PassengerBookings, seat: number) => {
		Alert.alert(
			`Cancel seat ${seat}?`,
			`Only seat ${seat} of ${nameOf(person)} will be free again. The other seats stay booked.${refundNote(person, "If this seat was paid for, its share goes back to the account.")}`,
			[
				{ text: "Keep seat", style: "cancel" },
				{ text: "Cancel seat", style: "destructive", onPress: () => cancelSeats(person, seat) },
			],
		);
	};

	const onWithoutNumberPress = (person: PassengerBookings, count: number) => {
		Alert.alert(
			`Cancel ${plural(count)} with unknown seat ${count === 1 ? "number" : "numbers"}?`,
			`Only ${count === 1 ? "this seat" : "these seats"} of ${nameOf(person)} will be cancelled. Their other seats stay booked.`,
			[
				{ text: count === 1 ? "Keep seat" : "Keep seats", style: "cancel" },
				{ text: count === 1 ? "Cancel seat" : "Cancel seats", style: "destructive", onPress: () => cancelSeats(person, "withoutNumber") },
			],
		);
	};

	// What may be cancelled of a person's bookings: in My Bookings only those not confirmed yet. Null when nothing.
	const cancellableOf = (person: PassengerBookings): PassengerBookings | null => {
		if (!canCancel) return null;
		if (show !== "mine") return person;
		const pending = person.bookings.filter((b) => !isConfirmed(b));
		return pending.length ? groupBookings(pending)[0] : null;
	};

	const renderSeats = (person: PassengerBookings) => {
		const target = cancellableOf(person);
		const isRemovable = (seat: number) => !!target && person.seatCount > 1 && target.seats.includes(seat);
		// Booked without choosing seats on the map.
		const withoutNumber = person.seatCount - person.seats.length;
		const unknownText = `${plural(withoutNumber)}, seat ${withoutNumber === 1 ? "number" : "numbers"} unknown`;
		const removableWithoutNumber = target ? target.seatCount - target.seats.length : 0;
		// When they have no other seats, Cancel does the same.
		const withoutNumberRemovable = removableWithoutNumber > 0 && person.seats.length > 0;
		return (
			<View style={styles.seats}>
				{person.seats.map((seat) => {
					const removable = isRemovable(seat);
					return (
					<TouchableOpacity
						key={seat}
						style={styles.seat}
						onPress={() => target && onSeatPress(target, seat)}
						disabled={!removable || !!cancelling}
						accessibilityRole={removable ? "button" : undefined}
						accessibilityLabel={removable ? `Cancel seat ${seat}` : `Seat ${seat}`}>
						<MaterialIcons name="event-seat" size={13} color="#4F46E5" />
						<Text style={styles.seatNumber}>{seat}</Text>
						{removable && <MaterialIcons name="close" size={13} color="#6B7280" style={{ marginLeft: 4 }} />}
					</TouchableOpacity>
					);
				})}
				{withoutNumber > 0 && (
					<TouchableOpacity
						style={[styles.seat, styles.withoutNumber]}
						onPress={() => target && onWithoutNumberPress(target, removableWithoutNumber)}
						disabled={!withoutNumberRemovable || !!cancelling}
						accessibilityRole={withoutNumberRemovable ? "button" : undefined}
						accessibilityLabel={`${withoutNumberRemovable ? "Cancel " : ""}${unknownText}`}>
						<MaterialIcons name="event-seat" size={13} color="#B45309" />
						<Text style={styles.withoutNumberText}>{unknownText}</Text>
						{withoutNumberRemovable && <MaterialIcons name="close" size={13} color="#6B7280" style={{ marginLeft: 4 }} />}
					</TouchableOpacity>
				)}
			</View>
		);
	};

	// Every place they chose, once.
	// In My Bookings it can be changed until the tour starts; canCancel isn't used, as that is only for admins.
	const canChangePickup = show === "mine" && ["Tour Planned", "Booking Start", "Booking Confirmation", "Tour Ready"].includes(status);
	const renderPickup = (person: PassengerBookings) => {
		const places = [...new Set(person.bookings.map((b) => (b.getInPlace || "").trim()).filter(Boolean))];
		if (!places.length && !canChangePickup && show !== "all") return null;
		const onMap = show === "all" ? pickupOf(person) : null;
		return (
			<View style={styles.pickupRow}>
				<MaterialIcons name="location-on" size={14} color={places.length ? "#047857" : "#9CA3AF"} />
				<Text style={[styles.pickupText, !places.length && { color: "#9CA3AF" }]} numberOfLines={2}>
					{places.length ? `Pick-up: ${places.join(" · ")}` : "No pick-up location"}
				</Text>
				{onMap && (
					<TouchableOpacity onPress={() => openPickup(onMap)} hitSlop={8} accessibilityRole="button"
						accessibilityLabel={`Show ${onMap.place} on the map`}>
						<Text style={styles.pickupChange}>Map</Text>
					</TouchableOpacity>
				)}
				{canChangePickup && (
					changingPickup ? <ActivityIndicator size="small" color="#4F46E5" style={{ marginLeft: 8 }} /> : (
						<TouchableOpacity onPress={() => onChangePickupPress(person)} hitSlop={8} accessibilityRole="button"
							accessibilityLabel={places.length ? "Change the pick-up location" : "Choose a pick-up location"}>
							<Text style={styles.pickupChange}>{places.length ? "Change" : "Choose"}</Text>
						</TouchableOpacity>
					)
				)}
			</View>
		);
	};

	const openPickup = (pickup: Pickup) => navigation.navigate("LocationAdd", {
		readOnly: true, latitude: pickup.latitude, longitude: pickup.longitude, placeName: pickup.place,
	});

	const renderConfirmed = (person: PassengerBookings) => {
		const confirmed = countBookedSeats(person.bookings.filter(isConfirmed));
		const all = confirmed === person.seatCount;
		const color = all ? "#047857" : "#B45309";
		const paid = moneyOf(person, "paid");
		const refunded = moneyOf(person, "refunded");
		return (
			<View style={styles.confirmedRow}>
				<MaterialIcons name={all ? "check-circle" : "schedule"} size={14} color={color} />
				<Text style={[styles.confirmedText, { color }]}>
					{all ? "Confirmed" : confirmed ? `${confirmed} of ${plural(person.seatCount)} confirmed` : status === "Cancelled" ? "Tour cancelled" : "Pending"}
					{show === "mine" && paid > 0 ? ` · ${formatMoney(paid)} paid` : ""}{show === "mine" && refunded > 0 ? ` · ${formatMoney(refunded)} returned` : ""}
				</Text>
			</View>
		);
	};

	// For admins: always there, so that it is clear who hasn't paid.
	const renderPaid = (person: PassengerBookings) => {
		const paid = moneyOf(person, "paid");
		const refunded = moneyOf(person, "refunded");
		return (
			<View style={styles.paidRow}>
				<Text style={styles.paidLabel}>Paid</Text>
				<Text style={[styles.paidAmount, { color: paid > 0 ? "#047857" : "#6B7280" }]}>{formatMoney(paid)}</Text>
				{refunded > 0 && <Text style={styles.paidLabel}> · {formatMoney(refunded)} returned</Text>}
			</View>
		);
	};

	const renderPerson = (person: PassengerBookings, index: number) => {
		const target = cancellableOf(person);
		// Some of their seats are confirmed: only the others are cancelled.
		const isPartial = !!target && target.seatCount < person.seatCount;
		return (
		<View key={person.key} style={[styles.row, index > 0 && styles.rowBorder]}>
			<TouchableOpacity
				style={styles.person}
				onPress={() => navigation.navigate("TourMyBooking", { id: scheduleId })}
				disabled={show !== "mine"}
				activeOpacity={0.6}
				accessibilityRole={show === "mine" ? "button" : undefined}
				accessibilityHint={show === "mine" ? "Shows the seats on the vehicle" : undefined}>
				<Text style={styles.name} numberOfLines={1}>{nameOf(person)}</Text>
				<Text style={styles.number} numberOfLines={1}>
					<Text style={styles.seatCount}>{plural(person.seatCount)}</Text>
					{person.name && person.mobileNumber ? ` · ${person.mobileNumber}` : ""}
				</Text>
				{renderSeats(person)}
				{renderPickup(person)}
				{renderConfirmed(person)}
				{show === "all" && renderPaid(person)}
				{show === "mine" && (
					<View style={styles.seeSeats}>
						<Text style={styles.seeSeatsText}>See on seat map</Text>
						<MaterialIcons name="chevron-right" size={18} color="#4F46E5" />
					</View>
				)}
			</TouchableOpacity>
			{target && (
				<TouchableOpacity
					style={[styles.cancelButton, !!cancelling && cancelling !== person.key && { opacity: 0.5 }]}
					onPress={() => onCancelPress(target)}
					disabled={!!cancelling}
					hitSlop={6}
					accessibilityRole="button"
					accessibilityLabel={`Cancel ${plural(target.seatCount)}${isPartial ? " not confirmed" : ""} of ${nameOf(person)}`}>
					{cancelling === person.key
						? <ActivityIndicator size="small" color="#DC2626" />
						: <Text style={styles.cancelText}>{isPartial ? "Cancel pending" : target.seatCount > 1 ? "Cancel all" : "Cancel"}</Text>}
				</TouchableOpacity>
			)}
		</View>
		);
	};

	const isListed = (booking: Booking): boolean => show === "all" || isBookingOf(booking, appStore.user.mobileNumber);
	const listed = bookings && bookings.filter(isListed);
	const listedCancelled = groupBookings(cancelled.filter(isListed));

	const renderCancelled = (person: PassengerBookings) => (
		<View key={person.key} style={[styles.row, styles.rowBorder]}>
			<View style={styles.person}>
				<Text style={[styles.name, styles.cancelledName]} numberOfLines={1}>{nameOf(person)}</Text>
				<Text style={styles.number} numberOfLines={2}>
					{person.seats.length ? `${person.seats.length === 1 ? "Seat" : "Seats"} ${[...new Set(person.seats)].join(", ")}` : plural(person.seatCount)}
					{show === "all" && person.name && person.mobileNumber ? ` · ${person.mobileNumber}` : ""}
					{moneyOf(person, "refunded") > 0 ? ` · ${formatMoney(moneyOf(person, "refunded"))} returned` : ""}
				</Text>
			</View>
			<Text style={styles.cancelledText}>Cancelled</Text>
		</View>
	);

	const unconfirmed = show === "mine" ? (listed || []).filter((b) => !isConfirmed(b)) : [];
	const isConfirmTime = status === "Booking Confirmation";
	const missing = payment && !payment.enough ? payment.price - payment.balance : 0;
	const canConfirm = isConfirmTime && !missing;
	// Greyed out until confirming starts, gone once it is over.
	const showConfirm = unconfirmed.length > 0 && ["Tour Planned", "Booking Start", "Booking Confirmation"].includes(status);
	const onConfirmPress = () => {
		const count = countBookedSeats(unconfirmed);
		const numbers = unconfirmed.flatMap(bookingSeats).sort((a, b) => a - b);
		Alert.alert(
			"Confirm your booking?",
			`You will travel on this tour with ${plural(count)}${numbers.length ? ` (${numbers.join(", ")})` : ""}.${payment && payment.price > 0
				? ` ${formatMoney(payment.price, payment.currency)} will be taken from your account, which leaves ${formatMoney(payment.balance - payment.price, payment.currency)}.` : ""}`,
			[
				{ text: "Not now", style: "cancel" },
				{ text: "Confirm", onPress: confirmMine },
			],
		);
	};

	// For admins: everyone's pick-up on one map.
	const people = show === "all" && listed ? groupBookings(listed) : [];
	const pickupPins = people.map((person) => ({ person, pickup: pickupOf(person) })).filter((pin) => pin.pickup) as { person: PassengerBookings; pickup: Pickup }[];
	const pickupMap = people.length > 0 && (
		<View style={styles.card}>
			<Text style={styles.title}>Pick-up locations</Text>
			<Text style={styles.pickupSummary}>
				{pickupPins.length === people.length
					? (people.length === 1 ? "The passenger has chosen a pick-up" : `All ${people.length} passengers have chosen a pick-up`)
					: `${pickupPins.length} of ${people.length} passengers have chosen a pick-up`}
			</Text>
			{pickupPins.length > 0 && (
				<View style={styles.pickupMap}>
					<MapView
						key={pickupPins.map((pin) => `${pin.pickup.latitude},${pin.pickup.longitude}`).join("|")}
						style={StyleSheet.absoluteFill}
						provider={PROVIDER_GOOGLE}
						initialRegion={regionOf(pickupPins.map((pin) => pin.pickup))}
						rotateEnabled={false}
						pitchEnabled={false}
						toolbarEnabled={false}
					>
						{pickupPins.map(({ person, pickup }) => (
							<Marker
								key={person.key}
								coordinate={{ latitude: pickup.latitude, longitude: pickup.longitude }}
								title={nameOf(person)}
								description={`${pickup.place} · ${plural(person.seatCount)}`}
								pinColor="#4F46E5"
							/>
						))}
					</MapView>
				</View>
			)}
		</View>
	);

	return (
		<>
		{pickupMap}
		<View style={styles.card}>
			<Text style={styles.title}>{show === "all" ? "Bookings" : "My Bookings"}{listed?.length ? ` · ${plural(countBookedSeats(listed))}` : ""}</Text>
			{loadError ? (
				<View style={styles.errorRow}>
					<Text style={styles.errorText}>Could not load the bookings. {loadError}</Text>
					<TouchableOpacity onPress={load} hitSlop={10} accessibilityRole="button">
						<Text style={styles.retry}>Try again</Text>
					</TouchableOpacity>
				</View>
			) : null}
			{listed ? (
				listed.length ? groupBookings(listed).map(renderPerson) : <Text style={styles.empty}>{show === "all" ? "No bookings yet" : "You have no bookings on this tour"}</Text>
			) : loadError ? null : <ActivityIndicator style={{ marginTop: 12 }} color="#4F46E5" />}
			{showConfirm && (
				<>
					{payment && (
						<View style={styles.payment}>
							<View style={styles.paymentRow}>
								<Text style={styles.paymentLabel}>Price for {plural(payment.seats)}</Text>
								<Text style={styles.paymentAmount}>{formatMoney(payment.price, payment.currency)}</Text>
							</View>
							<View style={styles.paymentRow}>
								<Text style={styles.paymentLabel}>Your account balance</Text>
								<Text style={[styles.paymentAmount, { color: missing ? "#DC2626" : "#047857" }]}>{formatMoney(payment.balance, payment.currency)}</Text>
							</View>
							{missing > 0 && (
								<TouchableOpacity style={styles.topUp} onPress={() => navigation.navigate("TopUp", { amount: missing })} hitSlop={8} accessibilityRole="button">
									<Text style={styles.topUpText}>Top up {formatMoney(missing, payment.currency)} more to confirm</Text>
									<MaterialIcons name="chevron-right" size={18} color="#4F46E5" />
								</TouchableOpacity>
							)}
						</View>
					)}
					<TouchableOpacity
						style={[styles.confirmButton, !canConfirm && styles.confirmButtonDisabled]}
						onPress={onConfirmPress}
						disabled={!canConfirm || confirming || !!cancelling || changingStatus}
						activeOpacity={0.85}
						accessibilityRole="button"
						accessibilityState={{ disabled: !canConfirm }}
						accessibilityLabel="Confirm booking">
						{confirming ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
							<>
								<MaterialIcons name="check-circle" size={18} color={canConfirm ? "#FFFFFF" : "#9CA3AF"} />
								<Text style={[styles.confirmButtonText, !canConfirm && { color: "#9CA3AF" }]}>Confirm Booking</Text>
							</>
						)}
					</TouchableOpacity>
					{!isConfirmTime && <Text style={styles.confirmNote}>You can confirm once the tour is at Booking Confirmation</Text>}
				</>
			)}
			{listedCancelled.length > 0 && <View style={styles.cancelledList}>{listedCancelled.map(renderCancelled)}</View>}
			{show === "all" && deposits && (
				<View style={styles.payment}>
					<View style={styles.paymentRow}>
						<Text style={styles.paymentLabel}>Total deposited</Text>
						<Text style={styles.paymentAmount}>{formatMoney(deposits.total, deposits.currency)}</Text>
					</View>
					{deposits.items.map((item) => (
						<View key={item.transactionId} style={[styles.paymentRow, styles.deposit]}>
							<View style={styles.person}>
								<Text style={styles.number}>{(bookings || []).concat(cancelled).find((b) => b.id === item.bookingId)?.name || item.mobileNumber}</Text>
								<Text style={styles.reference} selectable>Ref {item.transactionId}</Text>
							</View>
							<View style={styles.depositEnd}>
								<Text style={styles.paymentAmount}>{formatMoney(item.amount, deposits.currency)}</Text>
								{item.refunded > 0 && <Text style={styles.reference}>{item.status === "REFUNDED" ? "Returned" : `${formatMoney(item.refunded, deposits.currency)} returned`}</Text>}
							</View>
						</View>
					))}
				</View>
			)}
		</View>
		</>
	);
};

const styles = StyleSheet.create({
	// Same card as the rest of the page.
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 16,
		padding: 16,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: "#EEF0F5",
	},
	title: { fontSize: 15, fontWeight: "700", color: "#111827", marginBottom: 4 },
	empty: { marginTop: 4, fontSize: 14, color: "#6B7280" },
	row: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
	rowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	seatCount: { fontWeight: "700", color: "#4F46E5" },
	seats: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
	seat: { flexDirection: "row", alignItems: "center", minHeight: 30, marginRight: 6, marginBottom: 4, paddingHorizontal: 9, borderRadius: 10, backgroundColor: "#EEF2FF" },
	withoutNumber: { backgroundColor: "#FEF3C7" },
	withoutNumberText: { flexShrink: 1, marginLeft: 4, fontSize: 13, fontWeight: "600", color: "#B45309" },
	seatNumber: { marginLeft: 4, fontSize: 14, fontWeight: "700", color: "#4F46E5" },
	person: { flex: 1, marginRight: 12 },
	name: { fontSize: 15, fontWeight: "600", color: "#1E1B4B" },
	number: { marginTop: 2, fontSize: 13, color: "#6B7280" },
	cancelButton: { minWidth: 72, minHeight: 36, paddingHorizontal: 12, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#FEE2E2" },
	cancelText: { fontSize: 13, fontWeight: "700", color: "#DC2626" },
	seeSeats: { flexDirection: "row", alignItems: "center", marginTop: 6 },
	seeSeatsText: { fontSize: 13, fontWeight: "700", color: "#4F46E5" },
	cancelledList: { marginTop: 10 },
	cancelledName: { color: "#6B7280" },
	cancelledText: { fontSize: 13, fontWeight: "700", color: "#DC2626" },
	pickupSummary: { fontSize: 13, color: "#6B7280" },
	pickupMap: { marginTop: 12, height: 220, borderRadius: 12, overflow: "hidden", backgroundColor: "#EEF2FF" },
	pickupRow: { flexDirection: "row", alignItems: "center", marginTop: 2 },
	pickupChange: { marginLeft: 8, fontSize: 13, fontWeight: "700", color: "#4F46E5" },
	pickupText: { flexShrink: 1, marginLeft: 4, fontSize: 13, color: "#374151" },
	confirmedRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
	confirmedText: { flexShrink: 1, marginLeft: 4, fontSize: 13, fontWeight: "600" },
	paidRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", marginTop: 6 },
	paidLabel: { fontSize: 13, color: "#6B7280" },
	paidAmount: { marginLeft: 6, fontSize: 15, fontWeight: "700" },
	payment: { marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: "#F9FAFB" },
	paymentRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
	paymentLabel: { flexShrink: 1, marginRight: 8, fontSize: 13, color: "#6B7280" },
	paymentAmount: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	deposit: { marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#EEF0F5" },
	depositEnd: { alignItems: "flex-end" },
	reference: { marginTop: 2, fontSize: 11, color: "#6B7280" },
	topUp: { flexDirection: "row", alignItems: "center", marginTop: 6 },
	topUpText: { flexShrink: 1, fontSize: 13, fontWeight: "700", color: "#4F46E5" },
	confirmButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 46, marginTop: 10, borderRadius: 12, backgroundColor: "#047857" },
	confirmButtonDisabled: { backgroundColor: "#F3F4F6" },
	confirmButtonText: { marginLeft: 8, fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
	confirmNote: { marginTop: 6, fontSize: 12, textAlign: "center", color: "#6B7280" },
	errorRow: { marginTop: 4 },
	errorText: { fontSize: 13, lineHeight: 18, color: "#6B7280" },
	retry: { marginTop: 8, fontSize: 14, fontWeight: "700", color: "#4F46E5" },
});
