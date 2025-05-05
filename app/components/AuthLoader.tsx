import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { loadToken } from "@/store/slices/authSlice";
import { AppDispatch } from "@/store/store";

export default function AuthLoader() {
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    (async () => {
      console.log("AuthLoader: dispatching loadToken");
      await dispatch(loadToken());
      console.log("AuthLoader: loadToken dispatched");
    })();
  }, [dispatch]);

  return null;
}