import { useQuery } from "@tanstack/react-query";
import { personQueries } from "./person.queries";

export const useStaffOptions = (active = true) => useQuery(personQueries.staff(active));
