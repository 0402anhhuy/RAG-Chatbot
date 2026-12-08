package com.knowledgehub.dto.request;

import com.knowledgehub.entity.WorkspaceHub;
import jakarta.validation.constraints.Size;

public record WorkspaceUpdateRequest(
        @Size(max = 150) String name,
        @Size(max = 2000) String description,
        WorkspaceHub hub,
        @Size(max = 40) String iconKey,
        @Size(max = 20) String color,
        Boolean pinned,
        Boolean archived) {
}
