import React from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";

import { Header } from "@/components/header";
import { InstanceSidebar } from "@/components/sidebar";

import { InstanceProvider } from "@/contexts/InstanceContext";

interface LayoutProps {
  children: React.ReactNode;
}

function InstanceLayout({ children }: LayoutProps) {
  const { i18n } = useTranslation();
  const { instanceId } = useParams<{ instanceId: string }>();

  return (
    <InstanceProvider>
      <div dir={i18n.dir(i18n.language)} className="flex h-screen bg-background">
        <InstanceSidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Header instanceId={instanceId} />
          <main className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">{children}</main>
        </div>
      </div>
    </InstanceProvider>
  );
}

export { InstanceLayout };
