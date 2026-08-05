import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as usersApi from "../api/users.api";
import type { CreateUserInput, EditUserInput, ListUsersParams, SetActiveInput } from "../api/users.api";

const USERS_LIST_KEY = ["users", "list"];
const usersListKey = (params: ListUsersParams) => [...USERS_LIST_KEY, params];
const userDetailKey = (id: string) => ["users", "detail", id];

export function useUsersList(params: ListUsersParams) {
  return useQuery({
    queryKey: usersListKey(params),
    queryFn: () => usersApi.listUsers(params),
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: userDetailKey(id),
    queryFn: () => usersApi.getUserDetail(id),
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) => usersApi.createUser(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_LIST_KEY });
    },
  });
}

export function useEditUser(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EditUserInput) => usersApi.editUser(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_LIST_KEY });
      void queryClient.invalidateQueries({ queryKey: userDetailKey(id) });
    },
  });
}

export function useSetUserActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: SetActiveInput }) => usersApi.setUserActive(id, input),
    onSuccess: (_user, { id }) => {
      void queryClient.invalidateQueries({ queryKey: USERS_LIST_KEY });
      void queryClient.invalidateQueries({ queryKey: userDetailKey(id) });
    },
  });
}

export function useForceLogoutUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usersApi.forceLogoutUser(id),
    onSuccess: (_user, id) => {
      void queryClient.invalidateQueries({ queryKey: USERS_LIST_KEY });
      void queryClient.invalidateQueries({ queryKey: userDetailKey(id) });
    },
  });
}

export function useResetUserPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usersApi.resetUserPassword(id),
    onSuccess: (_user, id) => {
      void queryClient.invalidateQueries({ queryKey: USERS_LIST_KEY });
      void queryClient.invalidateQueries({ queryKey: userDetailKey(id) });
    },
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usersApi.deleteUser(id),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: USERS_LIST_KEY });
      void queryClient.invalidateQueries({ queryKey: userDetailKey(id) });
    },
  });
}
